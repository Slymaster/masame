//! Guest observation only. Never transmit credentials over this plain TCP connection.
//! https://www.pandanet.co.jp/English/sintro0.html documents the guest service.
use crate::failure::{Failure, Res};
use serde::Serialize;
use std::{collections::HashSet, time::Duration};
use tauri::State;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    sync::Mutex,
    time::{timeout, Instant},
};

const HOST: (&str, u16) = ("igs.joyjoy.net", 6969);
const LIMIT: usize = 512 * 1024;
const DEADLINE: Duration = Duration::from_secs(10);

#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Table {
    id: u32,
    white_rank: String,
    black_rank: String,
    size: u8,
    moves: u32,
}

// Only numeric metadata and checked ranks leave this module. No player handles,
// chat or untrusted server strings are saved, logged, or passed to the UI.
fn rank(raw: &str) -> String {
    let s = raw.trim().trim_end_matches('*');
    if !s.is_ascii() || !(2..=3).contains(&s.len()) {
        return String::new();
    }
    let (value, unit) = s.split_at(s.len() - 1);
    if matches!(unit, "d" | "k" | "p") && matches!(value.parse::<u8>(), Ok(1..=50)) {
        return s.to_string();
    }
    String::new()
}

fn parse_table(line: &str) -> Option<Table> {
    let line = line.trim().strip_prefix("7 ").unwrap_or(line.trim()).trim_start();
    let (id, players) = line.strip_prefix('[')?.split_once(']')?;
    let id = id.trim().parse::<u32>().ok().filter(|v| *v > 0)?;
    let (_, players) = players.split_once('[')?;
    let (white, other) = players.split_once(']')?;
    let (_, other) = other.trim_start().strip_prefix("vs")?.split_once('[')?;
    let (black, fields) = other.split_once(']')?;
    let mut numbers = fields.trim().strip_prefix('(')?.split_ascii_whitespace();
    let moves = numbers.next()?.parse().ok()?;
    let size = numbers.next()?.parse().ok()?;
    if !matches!(size, 9 | 13 | 19) {
        return None;
    }
    Some(Table { id, white_rank: rank(white), black_rank: rank(black), size, moves })
}

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Snapshot {
    // Top row first, aligned with the 2D BoardView.
    rows: Vec<Vec<i8>>,
}

#[derive(Default)]
struct Diagram {
    rows: Vec<Vec<i8>>,
    pending: Vec<u8>,
}

impl Diagram {
    fn row(&mut self, line: &[u8]) -> Option<Snapshot> {
        // Last-move brackets can replace a border. Count only complete rows
        // in descending numerical order and map both + and . to empty.
        let line = std::str::from_utf8(line).ok()?.trim();
        let start = line.find(|c: char| c.is_ascii_digit())?;
        let line = &line[start..];
        let end = line.find(|c: char| !c.is_ascii_digit())?;
        let number = line[..end].parse::<usize>().ok().filter(|n| (1..=19).contains(n))?;
        let mut body = line[end..].split(|c: char| c.is_ascii_digit()).next()?;
        if let (Some(l), Some(r)) = (body.find('|'), body.rfind('|')) {
            if l < r {
                body = &body[l + 1..r]
            }
        }
        if !(17..=55).contains(&body.len()) {
            return None;
        }
        let cells: Vec<_> = body
            .bytes()
            .filter_map(|b| match b {
                b'#' => Some(1),
                b'O' => Some(-1),
                b'.' | b'+' => Some(0),
                _ => None,
            })
            .collect();
        let n = cells.len();
        if !matches!(n, 9 | 13 | 19) {
            return None;
        }
        if number == n {
            self.rows.clear()
        }
        if n != number + self.rows.len() || self.rows.first().is_some_and(|r| r.len() != n) {
            self.rows.clear();
            return None;
        }
        self.rows.push(cells);
        (number == 1).then(|| Snapshot { rows: std::mem::take(&mut self.rows) })
    }

    /// TCP packets can split a row or contain a whole group of updates.
    fn ingest(&mut self, bytes: &[u8]) -> Res<Option<Snapshot>> {
        let mut latest = None;
        for &byte in bytes {
            if byte == b'\n' || byte == b'\r' {
                let line = std::mem::take(&mut self.pending);
                if let Some(s) = self.row(&line) {
                    latest = Some(s)
                }
            } else if self.pending.len() < 8192 {
                self.pending.push(byte)
            } else {
                return Err(Failure::new("pandanet_protocol"));
            }
        }
        Ok(latest)
    }
}

fn offline() -> Failure {
    Failure::new("pandanet_offline")
}
fn gone() -> Failure {
    Failure::new("pandanet_gone")
}

async fn send(stream: &mut TcpStream, msg: &[u8]) -> Res<()> {
    timeout(Duration::from_secs(3), stream.write_all(msg))
        .await
        .map_err(|_| offline())?
        .map_err(|_| offline())
}

async fn response(stream: &mut TcpStream, login: bool) -> Res<Vec<u8>> {
    let mut all = Vec::new();
    let mut buffer = [0; 8192];
    let until = Instant::now() + DEADLINE;
    loop {
        let left = until.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err(offline());
        }
        let wait = if all.is_empty() { left } else { left.min(Duration::from_millis(1600)) };
        match timeout(wait, stream.read(&mut buffer)).await {
            Ok(Ok(n)) if n > 0 => {
                if all.len() + n > LIMIT {
                    return Err(Failure::new("pandanet_protocol"));
                }
                all.extend_from_slice(&buffer[..n]);
                let end = all.trim_ascii_end();
                if (login && end.ends_with(b"login:")) || (!login && end.ends_with(b"#>")) {
                    break;
                }
            }
            Err(_) if !all.is_empty() => break,
            _ => return Err(offline()),
        }
    }
    Ok(all)
}

struct Guest {
    owner: u32,
    stream: TcpStream,
    available: HashSet<u32>,
    diagram: Diagram,
    watching: bool,
}

impl Guest {
    async fn connect(owner: u32) -> Res<(Self, Vec<Table>)> {
        let stream = timeout(DEADLINE, TcpStream::connect(HOST))
            .await
            .map_err(|_| offline())?
            .map_err(|_| offline())?;
        Self::from_stream(stream, owner).await
    }

    async fn from_stream(mut stream: TcpStream, owner: u32) -> Res<(Self, Vec<Table>)> {
        let banner = String::from_utf8_lossy(&response(&mut stream, true).await?).to_ascii_lowercase();
        if !banner.contains("login:") || !(banner.contains("pandanet") || banner.contains("igs")) {
            return Err(offline());
        }
        send(&mut stream, b"guest\r\n").await?;
        let greeting = String::from_utf8_lossy(&response(&mut stream, false).await?).to_ascii_lowercase();
        if greeting.contains("password:") || !(greeting.contains("guest") || greeting.contains("#>")) {
            return Err(offline());
        }
        send(&mut stream, b"games\r\n").await?;
        let data = response(&mut stream, false).await?;
        let mut available = HashSet::new();
        let tables: Vec<_> = String::from_utf8_lossy(&data)
            .lines()
            .filter_map(parse_table)
            .filter(|g| available.insert(g.id))
            .take(2500)
            .collect();
        if tables.is_empty() {
            return Err(Failure::new("pandanet_empty"));
        }
        Ok((Self { owner, stream, available, diagram: Diagram::default(), watching: false }, tables))
    }

    async fn watch(&mut self, id: u32) -> Res<Snapshot> {
        if self.watching || !self.available.contains(&id) {
            return Err(gone());
        }
        send(&mut self.stream, format!("observe {id}\r\n").as_bytes()).await?;
        self.watching = true;
        self.diagram.ingest(&response(&mut self.stream, false).await?)?.ok_or_else(gone)
    }

    async fn next(&mut self) -> Res<Option<Snapshot>> {
        if !self.watching {
            return Err(gone());
        }
        let mut buf = [0; 8192];
        match timeout(Duration::from_secs(4), self.stream.read(&mut buf)).await {
            Err(_) => Ok(None), // the players are thinking
            Ok(Ok(n)) if n > 0 => {
                let data = &buf[..n];
                let text = String::from_utf8_lossy(data).to_ascii_lowercase();
                if ["has resigned", "has ended", "game is over", "no longer observing", "game adjourned"]
                    .iter()
                    .any(|s| text.contains(s))
                {
                    return Err(gone());
                }
                self.diagram.ingest(data)
            }
            _ => Err(offline()),
        }
    }
}

#[derive(Default)]
pub struct Pandanet {
    guest: Mutex<Option<Guest>>,
}

#[tauri::command]
pub async fn pandanet_list(state: State<'_, Pandanet>, owner: u32) -> Res<Vec<Table>> {
    let mut slot = state.guest.lock().await;
    if let Some(mut old) = slot.take() {
        let _ = send(&mut old.stream, b"quit\r\n").await;
    }
    let (guest, list) = Guest::connect(owner).await?;
    *slot = Some(guest);
    Ok(list)
}

#[tauri::command]
pub async fn pandanet_watch(state: State<'_, Pandanet>, owner: u32, id: u32) -> Res<Snapshot> {
    let mut slot = state.guest.lock().await;
    let guest = slot.as_mut().filter(|s| s.owner == owner).ok_or_else(gone)?;
    let snapshot = guest.watch(id).await;
    if snapshot.is_err() {
        *slot = None;
    }
    snapshot
}

#[tauri::command]
pub async fn pandanet_next(state: State<'_, Pandanet>, owner: u32) -> Res<Option<Snapshot>> {
    let mut slot = state.guest.lock().await;
    let guest = slot.as_mut().filter(|s| s.owner == owner).ok_or_else(gone)?;
    let snapshot = guest.next().await;
    if snapshot.is_err() {
        *slot = None;
    }
    snapshot
}

#[tauri::command]
pub async fn pandanet_close(state: State<'_, Pandanet>, owner: u32) -> Res<()> {
    let mut slot = state.guest.lock().await;
    if slot.as_ref().is_some_and(|s| s.owner == owner) {
        if let Some(mut guest) = slot.take() {
            let _ = send(&mut guest.stream, b"quit\r\n").await;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::{
        io::{AsyncBufReadExt, BufReader},
        net::TcpListener,
    };

    fn synthetic_board(n: usize) -> String {
        (1..=n)
            .rev()
            .map(|r| {
                let mut row = vec!["."; n];
                if r == n {
                    row[0] = "#";
                    row[1] = "O";
                    row[2] = "+";
                }
                let border = if r == n { '>' } else { '|' };
                format!("{r:2}{border}{}|{r:2}\r\n", row.join(" "))
            })
            .collect()
    }

    #[test]
    fn table_metadata_only() {
        let t = parse_table("[ 12] A [ 1d*] vs. B [ 4k ] ( 231 19 0 6.5 10 I) (  0)").unwrap();
        assert_eq!(
            t,
            Table { id: 12, white_rank: "1d".into(), black_rank: "4k".into(), moves: 231, size: 19 }
        );
        assert!(parse_table("[ 12] A [ 1d] vs. B [ 4k ] ( 231 53 0 6.5 10 I)").is_none());
        assert!(parse_table("[ -2] A [ 1d] vs. B [ 4k ] ( 231 19 0 6.5 10 I)").is_none());
        assert!(rank("arbitrary").is_empty());
        assert!(rank("0k").is_empty());
    }

    #[test]
    fn fragmented_boards_are_atomic_and_oriented() {
        for n in [9, 13, 19] {
            let raw = synthetic_board(n);
            let mut reader = Diagram::default();
            let mut count = 0;
            for c in raw.as_bytes().chunks(7) {
                if let Some(s) = reader.ingest(c).unwrap() {
                    assert_eq!(s.rows.len(), n);
                    assert_eq!(&s.rows[0][..3], &[1, -1, 0]);
                    assert!(s.rows.iter().all(|row| row.len() == n));
                    count += 1;
                }
            }
            assert_eq!(count, 1);
            assert!(reader.ingest(raw.split_once('\n').unwrap().1.as_bytes()).unwrap().is_none());
            assert!(reader.ingest(&vec![b' '; 8193]).is_err());
        }
    }

    #[tokio::test]
    async fn guest_flow_loopback() {
        let server = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = server.local_addr().unwrap();
        let task = tokio::spawn(async move {
            let (mut socket, _) = server.accept().await.unwrap();
            let (input, mut output) = socket.split();
            let mut lines = BufReader::new(input).lines();
            output.write_all(b"IGS test login: ").await.unwrap();
            assert_eq!(lines.next_line().await.unwrap().as_deref(), Some("guest"));
            output.write_all(b"Guest\n#> ").await.unwrap();
            assert_eq!(lines.next_line().await.unwrap().as_deref(), Some("games"));
            output.write_all(b"[123] A [ 4k ] vs. B [ 1k ] ( 15  9  0 6.5 10 I) ( 0)\n#> ").await.unwrap();
            assert_eq!(lines.next_line().await.unwrap().as_deref(), Some("observe 123"));
            let board = synthetic_board(9);
            output.write_all(format!("{board}#> ").as_bytes()).await.unwrap();
            tokio::time::sleep(Duration::from_millis(150)).await;
            output.write_all(board.replace("# O", "O O").as_bytes()).await.unwrap();
        });
        let stream = TcpStream::connect(address).await.unwrap();
        let (mut guest, tables) = Guest::from_stream(stream, 42).await.unwrap();
        assert_eq!(tables.len(), 1);
        assert_eq!(guest.watch(1).await, Err(gone()));
        let first = guest.watch(123).await.unwrap();
        assert_eq!(guest.watch(123).await, Err(gone()));
        let second = guest.next().await.unwrap().unwrap();
        assert_ne!(first, second);
        task.await.unwrap();
    }

    #[tokio::test]
    #[ignore = "public IGS guest connection, no account or play"]
    async fn live_guest() {
        let (mut guest, tables) = Guest::connect(42).await.unwrap();
        let first = guest.watch(tables[tables.len() / 2].id).await.unwrap();
        let mut changed = false;
        for _ in 0..12 {
            if let Some(s) = guest.next().await.unwrap() {
                if s != first {
                    changed = true;
                    break;
                }
            }
        }
        let _ = send(&mut guest.stream, b"quit\r\n").await;
        println!(
            "Public tables {}. Board size {}. New position {}.",
            tables.len(),
            first.rows.len(),
            changed
        );
        assert!(changed);
    }
}
