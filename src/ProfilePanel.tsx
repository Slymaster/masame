import { ui } from './i18n/ui'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { askFirst } from './files'
import { isMobile } from './platform'
import { Seal } from './Seal'
import './profile.css'
import { lang } from './i18n'
import { inTauri } from './katago'
import { flushWrites } from './library'
import { applyProfile, cancelPreview, exportProfile, inspectProfile, profileStatus, type Backups, type ProfileComparison, type ProfileSource } from './profile'
import { saveWarning, subscribeSave, warnSave } from './profileSave'

const copy = {
  fr: {
    beforeCoach: 'Avant la 1.2', title: 'Profil et sauvegardes', export: 'Exporter mon profil', import: 'Ouvrir une sauvegarde', daily: 'Copie du jour',
    previous: 'Profil précédent', restore: 'Restaurer', work: 'Vérification du profil…', ok: 'Profil exporté.',
    info: 'Parties, analyses, exercices, progression et réglages. Le fichier est lisible en clair. Identifiants OGS et réseaux KataGo exclus.',
    detail: 'Une copie locale est créée au démarrage, au plus une fois par 24 heures.',
    fail: 'Opération impossible. Vérifie le fichier, sa version et l’espace disponible.', big: 'Le profil dépasse la taille prise en charge (128 Mio).',
    question: 'Restaurer ce profil ?', file: 'Fichier .masame', current: 'Actuel', backupLabel: 'Sauvegarde',
    games: 'Parties', reviews: 'Analyses', draft: 'Brouillon d’étude', workshops: 'Ateliers', yes: 'Oui', no: 'Non',
    confirm: (date: string, n: number, r: number) => `Sauvegarde du ${date} · ${n} partie${n > 1 ? 's' : ''} · ${r} analyse${r > 1 ? 's' : ''}. Remplacer le profil actuel et rouvrir Masame ? Une copie du profil précédent sera conservée.`,
    missing: (n: number) => n === 1 ? 'Une partie locale est absente de cette sauvegarde.' : `${n.toLocaleString('fr')} parties locales sont absentes de cette sauvegarde.`,
    replace: 'La sauvegarde remplacera tout ton profil, y compris ta progression et tes réglages.',
    recover: 'Tu pourras revenir à l’état actuel avec « Profil précédent ».',
    cancel: 'Annuler', accept: 'Restaurer et rouvrir', applying: 'Restauration du profil…',
    online: 'Tu ne peux pas restaurer un profil pendant une partie en ligne ou une connexion en cours.',
    timed: 'Termine la partie chronométrée avant de restaurer un profil.',
    analysis: 'Attends la fin du calcul ou quitte l’analyse avant de restaurer un profil.',
    unsaved: 'Enregistre les derniers coups de la partie en SGF avant de restaurer un profil.',
    leave: 'Reviens à la partie et enregistre son SGF avant de restaurer un profil.',
    saveGame: 'Enregistrer la partie en SGF…', saving: 'Enregistrement de la partie…',
    sgfDone: 'Partie enregistrée. Tu peux maintenant ouvrir une sauvegarde.',
    sgfFail: 'Échec de l’enregistrement du SGF. Vérifie le dossier choisi et l’espace disponible.',
    save: 'Enregistrement non confirmé. Garde Masame ouvert et vérifie l’espace disponible.', retry: 'Réessayer',
    reverted: 'La restauration a échoué. Le profil précédent a été rétabli.', recovered: 'Profil restauré.',
    backup: 'La copie automatique du profil a échoué.', close: 'Fermer',
  },
  en: {
    beforeCoach: 'Before 1.2', title: 'Profile and backups', export: 'Export profile', import: 'Open a backup', daily: 'Daily backup',
    previous: 'Previous profile', restore: 'Restore', work: 'Checking your profile…', ok: 'Profile exported.',
    info: 'Games, analyses, exercises, progress and settings. The file is unencrypted. OGS credentials and KataGo networks are excluded.',
    detail: 'Masame makes a local copy on launch, at most once every 24 hours.',
    fail: 'Could not finish. Check the file, its version and free disk space.', big: 'The profile exceeds the supported size (128 MiB).',
    question: 'Restore this profile?', file: '.masame file', current: 'Current', backupLabel: 'Backup',
    games: 'Games', reviews: 'Reviews', draft: 'Study draft', workshops: 'Workshops', yes: 'Yes', no: 'No',
    confirm: (date: string, n: number, r: number) => `Backup from ${date} · ${n} game${n === 1 ? '' : 's'} · ${r} review${r === 1 ? '' : 's'}. Replace this profile and reopen Masame? A copy of your previous profile will be kept.`,
    missing: (n: number) => n === 1 ? 'One local game is missing from this backup.' : `${n.toLocaleString('en')} local games are missing from this backup.`,
    replace: 'The backup will replace your entire profile, including your progress and settings.',
    recover: 'Use “Previous profile” to return to the current state.',
    cancel: 'Cancel', accept: 'Restore and reopen', applying: 'Restoring profile…',
    online: 'You cannot restore a profile while playing online or connecting to a game.',
    timed: 'Finish the timed game before restoring a profile.',
    analysis: 'Wait for the engine or leave the analysis before restoring a profile.',
    unsaved: 'Save your latest moves as an SGF file before restoring a profile.',
    leave: 'Return to the game and save its SGF before restoring a profile.',
    saveGame: 'Save game as SGF…', saving: 'Saving your game…',
    sgfDone: 'Game saved. You can now open a backup.',
    sgfFail: 'Could not save the SGF. Check the selected folder and available disk space.',
    save: 'Could not confirm the save. Keep Masame open and check free disk space.', retry: 'Try again',
    reverted: 'Could not restore. Your previous profile was recovered.', recovered: 'Profile restored.',
    backup: 'The automatic profile backup failed.', close: 'Close',
  },
  ko: {
    beforeCoach: '1.2 이전', title: '프로필 및 백업', export: '프로필 내보내기', import: '백업 열기', daily: '일일 백업',
    previous: '이전 프로필', restore: '복원', work: '프로필 확인 중…', ok: '프로필을 내보냈습니다.',
    info: '대국, 분석, 연습, 진행 상황 및 설정. 파일은 암호화되지 않았습니다. OGS 자격 증명서와 KataGo 네트워크는 제외됩니다.',
    detail: 'Masame는 출시 시 현지 복제를 수행하며, 최대 24시간마다 한 번만 수행합니다.',
    fail: '완료할 수 없습니다. 파일을 확인하고, 버전과 무료 디스크 공간을 확인하십시오.', big: '프로필이 지원되는 크기(128 MiB)를 초과했습니다.',
    question: '이 프로필을 복원할까요?', file: '.masame 파일', current: '현재', backupLabel: '백업',
    games: '대국', reviews: '복기', draft: '연구 초안', workshops: '공방', yes: '예', no: '아니요',
    confirm: (date: string, n: number, r: number) => `${date} 백업 · 대국 ${n}건 · 분석 ${r}건. 현재 프로필을 바꾸고 Masame를 다시 여시겠습니까? 이전 프로필의 사본은 보관됩니다.`,
    missing: (n: number) => n === 1 ? '이 백업에서 한 개의 지역 대국이 누락되었습니다.' : `${n.toLocaleString('ko-KR')} 이 백업에서 로컬 대국이 누락되었습니다.`,
    replace: '백업은 진행 상황과 설정을 포함한 전체 프로필을 대체합니다.',
    recover: '현재 상태로 돌아가려면 \'이전 프로필\'을 사용합니다.',
    cancel: '취소', accept: '복원 후 다시 열기', applying: '프로필 복원 중…',
    online: '온라인에서 플레이하거나 대국에 연결하는 동안 프로필을 복구할 수 없습니다.',
    timed: '프로필을 복원하기 전에 시간 제한 대국을 완료합니다.',
    analysis: '프로필을 복원하기 전에 엔진을 기다리거나 분석을 중단합니다.',
    unsaved: '프로필을 복원하기 전에 최신 이동을 SGF 파일로 저장하십시오.',
    leave: '프로필을 복원하기 전에 대국으로 돌아가 SGF를 저장하십시오.',
    saveGame: 'SGF로 저장…', saving: '기보 저장 중…',
    sgfDone: '대국이 저장되었습니다. 이제 백업을 열 수 있습니다.',
    sgfFail: 'SGF를 저장할 수 없습니다. 선택한 폴더와 사용 가능한 디스크 공간을 확인하십시오.',
    save: '저장을 확인할 수 없습니다. Masame를 열어두고 무료 디스크 공간을 확인하십시오.', retry: '다시 시도',
    reverted: '복구할 수 없습니다. 이전 프로필이 복구되었습니다.', recovered: '프로필을 복원했습니다.',
    backup: '자동 프로필 백업이 실패했습니다.', close: '닫기',
  },
  ja: {
    beforeCoach: '1.2より前', title: 'プロフィールとバックアップ', export: 'プロフィールを書き出す', import: 'バックアップを開く', daily: '日次バックアップ',
    previous: '以前のプロフィール', restore: '復元', work: 'プロフィールを確認中…', ok: 'プロフィールを書き出しました。',
    info: '対局、分析、練習、進捗状況、設定。ファイルは暗号化されていません。OGS認証情報とKataGoネットワークは除外されます。',
    detail: 'Masameは、リリース時にローカルコピーを作成し、最大で24時間ごとに1回だけします。',
    fail: '完了できませんでした。ファイル、バージョン、および無料ディスク容量を確認してください。', big: 'プロフィールはサポートされているサイズ（128 MiB）を超えています。',
    question: 'このプロフィールを復元しますか？', file: '.masameファイル', current: '現在', backupLabel: 'バックアップ',
    games: '対局', reviews: '検討', draft: '研究の下書き', workshops: '工房', yes: 'はい', no: 'いいえ',
    confirm: (date: string, n: number, r: number) => `${date}のバックアップ · 対局${n}局 · 検討${r}件。現在のプロフィールを置き換えてMasameを開き直しますか？以前のプロフィールのコピーは保持されます。`,
    missing: (n: number) => n === 1 ? 'このバックアップには、1つのローカル対局が欠けています。' : `${n.toLocaleString('ja-JP')} このバックアップにはローカル対局が欠けています。`,
    replace: 'バックアップは、進捗状況や設定を含むプロフィールのすべてを置き換えます。',
    recover: '「前のプロフィール」を使用して、現在の状態に戻ります。',
    cancel: 'キャンセル', accept: '復元して開き直す', applying: 'プロフィールを復元中…',
    online: 'オンラインでプレイしている場合や対局に接続している間は、プロファイルを復元することはできません。',
    timed: 'プロフィールを復元する前に、タイム制限付きの対局を終了してください。',
    analysis: 'プロファイルを復元する前に、エンジンが起動するのを待つか、分析を完了させるかします。',
    unsaved: 'プロフィールを復元する前に、最新の動きをSGFファイルとして保存してください。',
    leave: 'プロファイルを復元する前に、対局に戻ってSGFを保存してください。',
    saveGame: 'SGFで保存…', saving: '棋譜を保存中…',
    sgfDone: '対局が保存されました。これでバックアップを開くことができます。',
    sgfFail: 'SGFを保存できませんでした。選択されたフォルダと利用可能なディスク容量を確認してください。',
    save: '保存が確認できませんでした。Masameを保持し、無料ディスク容量を確認してください。', retry: 'もう一度',
    reverted: '復元できませんでした。以前のプロフィールは復元されました。', recovered: 'プロフィールを復元しました。',
    backup: '自動プロフィールバックアップに失敗しました。', close: '閉じる',
  },
  de: {
    beforeCoach: 'Vor 1.2', title: 'Profil und Sicherungen', export: 'Profil exportieren', import: 'Sicherung öffnen', daily: 'Tägliche Sicherung',
    previous: 'Vorheriges Profil', restore: 'Wiederherstellen', work: 'Profil wird geprüft…', ok: 'Profil exportiert.',
    info: 'Spiele, Analysen, Übungen, Fortschritte und Einstellungen. Die Datei ist nicht verschlüsselt. OGS-Zugangsdaten und KataGo-Netzwerke sind ausgeschlossen.',
    detail: 'Masame erstellt bei der Veröffentlichung eine lokale Kopie, höchstens einmal alle 24 Stunden.',
    fail: 'Konnte nicht abgeschlossen werden. Überprüfen Sie die Datei, ihre Version und den freien Speicherplatz.', big: 'Das Profil überschreitet die unterstützte Größe (128 MiB).',
    question: 'Profil wiederherstellen?', file: '.masame-Datei', current: 'Aktuell', backupLabel: 'Sicherung',
    games: 'Partien', reviews: 'Analysen', draft: 'Studienentwurf', workshops: 'Werkstätten', yes: 'Ja', no: 'Nein',
    confirm: (date: string, n: number, r: number) => `Sicherung vom ${date} · Partien: ${n} · Analysen: ${r}. Profil ersetzen und Masame neu öffnen? Eine Kopie des bisherigen Profils bleibt erhalten.`,
    missing: (n: number) => n === 1 ? 'Ein lokales Spiel fehlt in dieser Sicherung.' : `${n.toLocaleString('de-DE')} Lokale Spiele fehlen in diesem Backup.`,
    replace: 'Die Sicherung wird Ihr gesamtes Profil ersetzen, einschließlich Ihres Fortschritts und Ihrer Einstellungen.',
    recover: 'Verwenden Sie „Vorheriges Profil“, um zum aktuellen Zustand zurückzukehren.',
    cancel: 'Abbrechen', accept: 'Wiederherstellen und öffnen', applying: 'Profil wird wiederhergestellt…',
    online: 'Sie können kein Profil wiederherstellen, während Sie online spielen oder sich mit einem Spiel verbinden.',
    timed: 'Beende das zeitlich begrenzte Spiel, bevor du ein Profil wiederherstellst.',
    analysis: 'Warte auf den Motor oder beende die Analyse, bevor du ein Profil wiederherstellst.',
    unsaved: 'Speichern Sie Ihre neuesten Züge als SGF-Datei, bevor Sie ein Profil wiederherstellen.',
    leave: 'Kehren Sie zum Spiel zurück und speichern Sie dessen SGF, bevor Sie ein Profil wiederherstellen.',
    saveGame: 'Als SGF speichern…', saving: 'Partie wird gespeichert…',
    sgfDone: 'Spiel gespeichert. Sie können jetzt eine Sicherung öffnen.',
    sgfFail: 'Das SGF konnte nicht gespeichert werden. Überprüfen Sie den ausgewählten Ordner und den verfügbaren Speicherplatz.',
    save: 'Die Speicherung konnte nicht bestätigt werden. Halten Sie Masame geöffnet und prüfen Sie den freien Speicherplatz.', retry: 'Erneut versuchen',
    reverted: 'Könnte nicht wiederhergestellt werden. Ihr vorheriges Profil wurde wiederhergestellt.', recovered: 'Profil wiederhergestellt.',
    backup: 'Der automatische Profil-Backup ist fehlgeschlagen.', close: 'Schließen',
  },
  it: {
    beforeCoach: 'Prima della 1.2', title: 'Profilo e backup', export: 'Esporta profilo', import: 'Apri backup', daily: 'Backup giornaliero',
    previous: 'Profilo precedente', restore: 'Ripristina', work: 'Verifica del profilo…', ok: 'Profilo esportato.',
    info: 'Giochi, analisi, esercizi, progressi e impostazioni. Il file non è crittografato. Le credenziali OGS e le reti KataGo sono escluse.',
    detail: 'Masame crea una copia locale al lancio, al massimo una volta ogni 24 ore.',
    fail: 'Impossibile completare. Controlla il file, la sua versione e lo spazio disco libero.', big: 'Il profilo supera la dimensione supportata (128 MiB).',
    question: 'Ripristinare questo profilo?', file: 'File .masame', current: 'Attuale', backupLabel: 'Backup',
    games: 'Partite', reviews: 'Analisi', draft: 'Bozza dello studio', workshops: 'Laboratori', yes: 'Sì', no: 'No',
    confirm: (date: string, n: number, r: number) => `Backup del ${date} · Partite: ${n} · Analisi: ${r}. Sostituire il profilo e riaprire Masame? Verrà conservata una copia del profilo precedente.`,
    missing: (n: number) => n === 1 ? 'Un gioco locale manca da questo backup.' : `${n.toLocaleString('it-IT')} i giochi locali mancano da questo backup.`,
    replace: 'Il backup sostituirà l\'intero tuo profilo, incluso il tuo progresso e le impostazioni.',
    recover: 'Usa "Profilo precedente" per tornare allo stato attuale.',
    cancel: 'Annulla', accept: 'Ripristina e riapri', applying: 'Ripristino del profilo…',
    online: 'Non è possibile ripristinare un profilo mentre si sta giocando online o collegandosi a un gioco.',
    timed: 'Completa la partita a tempo prima di ripristinare un profilo.',
    analysis: 'Aspetta il motore o lascia l\'analisi prima di ripristinare un profilo.',
    unsaved: 'Salva le tue ultime mosse come un file SGF prima di ripristinare un profilo.',
    leave: 'Torna al gioco e salva il suo SGF prima di ripristinare un profilo.',
    saveGame: 'Salva come SGF…', saving: 'Salvataggio partita…',
    sgfDone: 'Gioco salvato. Ora puoi aprire un backup.',
    sgfFail: 'Impossibile salvare il SGF. Controlla la cartella selezionata e lo spazio disco disponibile.',
    save: 'Impossibile confermare il salvataggio. Mantieni Masame aperto e verifica lo spazio disco libero.', retry: 'Riprova',
    reverted: 'Impossibile ripristinare. Il tuo profilo precedente è stato recuperato.', recovered: 'Profilo ripristinato.',
    backup: 'Il backup automatico del profilo non è andato a buon fine.', close: 'Chiudi',
  },
  zh: {
    beforeCoach: '升级到 1.2 前', title: '配置与备份', export: '导出配置', import: '打开备份', daily: '每日备份',
    previous: '上一份配置', restore: '恢复', work: '正在检查配置…', ok: '配置已导出。',
    info: '包含棋谱、复盘、练习、进度和设置。文件为明文格式，不包含 OGS 登录凭据和 KataGo 网络模型。',
    detail: 'Masame 会在启动时创建本地备份，每 24 小时最多一次。',
    fail: '操作失败。请检查文件、版本和可用磁盘空间。', big: '配置超过支持的大小上限（128 MiB）。',
    question: '确定恢复此配置吗？', file: '.masame 文件', current: '当前', backupLabel: '备份',
    games: '对局', reviews: '复盘', draft: '研究草稿', workshops: '专题', yes: '是', no: '否',
    confirm: (date: string, n: number, r: number) => `${date} 的备份 · ${n} 局对局 · ${r} 份复盘。是否替换当前配置并重新打开 Masame？系统会保留一份原配置的副本。`,
    missing: (n: number) => n === 1 ? '此备份中缺少 1 局本地对局。' : `此备份中缺少 ${n.toLocaleString('zh-CN')} 局本地对局。`,
    replace: '此备份将替换你的全部配置，包括进度和设置。',
    recover: '之后可通过“上一份配置”恢复到当前状态。',
    cancel: '取消', accept: '恢复并重新打开', applying: '正在恢复配置…',
    online: '正在线对弈或连接对局时无法恢复配置。',
    timed: '请先结束计时对局，再恢复配置。',
    analysis: '请等待引擎计算结束或退出分析模式后，再恢复配置。',
    unsaved: '请先将最新着法保存为 SGF 文件，再恢复配置。',
    leave: '请返回对局并保存其 SGF 文件后，再恢复配置。',
    saveGame: '将对局保存为 SGF…', saving: '正在保存对局…',
    sgfDone: '对局已保存。现在可以打开备份了。',
    sgfFail: '保存 SGF 失败。请检查所选文件夹和可用磁盘空间。',
    save: '无法确认保存结果。请保持 Masame 打开并检查可用磁盘空间。', retry: '重试',
    reverted: '恢复失败，已还原为上一份配置。', recovered: '配置已恢复。',
    backup: '自动备份配置失败。', close: '关闭',
  },
  es: {
    beforeCoach: 'Antes de la 1.2', title: 'Perfil y copias de seguridad', export: 'Exportar mi perfil', import: 'Abrir una copia', daily: 'Copia diaria',
    previous: 'Perfil anterior', restore: 'Restaurar', work: 'Verificando tu perfil…', ok: 'Perfil exportado.',
    info: 'Partidas, análisis, ejercicios, progreso y ajustes. El archivo no está cifrado. Se excluyen los datos de acceso a OGS y las redes de KataGo.',
    detail: 'Al iniciar, Masame guarda una copia local como máximo una vez cada 24 horas.',
    fail: 'No se pudo completar la operación. Revisa el archivo, su versión y el espacio libre en el disco.', big: 'El perfil supera el límite de 128 MiB.',
    question: '¿Restaurar este perfil?', file: 'Archivo .masame', current: 'Actual', backupLabel: 'Copia',
    games: 'Partidas', reviews: 'Revisiones', draft: 'Borrador de estudio', workshops: 'Talleres', yes: 'Sí', no: 'No',
    confirm: (date: string, n: number, r: number) => `Copia del ${date} · ${n} partida${n === 1 ? '' : 's'} · ${r} ${r === 1 ? 'revisión' : 'revisiones'}. ¿Reemplazar el perfil actual y volver a abrir Masame? Se conservará una copia del perfil anterior.`,
    missing: (n: number) => n === 1 ? 'Falta una partida local en esta copia.' : `Faltan ${n.toLocaleString('es-PY')} partidas locales en esta copia.`,
    replace: 'La copia reemplazará todo tu perfil, incluidos tu progreso y tus ajustes.',
    recover: 'Usa «Perfil anterior» para volver al estado actual.',
    cancel: 'Cancelar', accept: 'Restaurar y volver a abrir', applying: 'Restaurando el perfil…',
    online: 'No puedes restaurar un perfil mientras juegas en línea o te conectas a una partida.',
    timed: 'Termina la partida con reloj antes de restaurar un perfil.',
    analysis: 'Espera a que el motor termine o sal del análisis antes de restaurar un perfil.',
    unsaved: 'Guarda las últimas jugadas en un archivo SGF antes de restaurar un perfil.',
    leave: 'Vuelve a la partida y guarda su SGF antes de restaurar un perfil.',
    saveGame: 'Guardar la partida en SGF…', saving: 'Guardando tu partida…',
    sgfDone: 'Partida guardada. Ya puedes abrir una copia de seguridad.',
    sgfFail: 'No se pudo guardar el SGF. Revisa la carpeta elegida y el espacio libre en el disco.',
    save: 'No se pudo confirmar que se guardaran los datos. Mantén Masame abierto y revisa el espacio libre en el disco.', retry: 'Reintentar',
    reverted: 'Falló la restauración. Se recuperó el perfil anterior.', recovered: 'Perfil restaurado.',
    backup: 'Falló la copia de seguridad automática del perfil.', close: 'Cerrar',
  },
  pt: {
    beforeCoach: 'Antes da 1.2', title: 'Perfil e backups', export: 'Exportar meu perfil', import: 'Abrir um backup', daily: 'Backup diário',
    previous: 'Perfil anterior', restore: 'Restaurar', work: 'Verificando seu perfil…', ok: 'Perfil exportado.',
    info: 'Partidas, análises, exercícios, progresso e configurações. O arquivo não é criptografado. As credenciais do OGS e as redes do KataGo ficam de fora.',
    detail: 'Ao iniciar, o Masame cria uma cópia local no máximo uma vez a cada 24 horas.',
    fail: 'Não foi possível concluir a operação. Confira o arquivo, a versão e o espaço livre em disco.', big: 'O perfil ultrapassa o limite de 128 MiB.',
    question: 'Restaurar este perfil?', file: 'Arquivo .masame', current: 'Atual', backupLabel: 'Backup',
    games: 'Partidas', reviews: 'Revisões', draft: 'Rascunho de estudo', workshops: 'Ateliês', yes: 'Sim', no: 'Não',
    confirm: (date: string, n: number, r: number) => `Backup de ${date} · ${n} partida${n === 1 ? '' : 's'} · ${r} ${r === 1 ? 'revisão' : 'revisões'}. Substituir o perfil atual e reabrir o Masame? Uma cópia do perfil anterior será mantida.`,
    missing: (n: number) => n === 1 ? 'Falta uma partida local neste backup.' : `Faltam ${n.toLocaleString('pt-BR')} partidas locais neste backup.`,
    replace: 'O backup substituirá todo o seu perfil, incluindo seu progresso e suas configurações.',
    recover: 'Use “Perfil anterior” para voltar ao estado atual.',
    cancel: 'Cancelar', accept: 'Restaurar e reabrir', applying: 'Restaurando o perfil…',
    online: 'Não é possível restaurar um perfil enquanto você joga online ou se conecta a uma partida.',
    timed: 'Termine a partida com relógio antes de restaurar um perfil.',
    analysis: 'Aguarde o fim do cálculo ou saia da análise antes de restaurar um perfil.',
    unsaved: 'Salve as últimas jogadas em um arquivo SGF antes de restaurar um perfil.',
    leave: 'Volte à partida e salve o SGF antes de restaurar um perfil.',
    saveGame: 'Salvar partida em SGF…', saving: 'Salvando sua partida…',
    sgfDone: 'Partida salva. Agora você pode abrir um backup.',
    sgfFail: 'Não foi possível salvar o SGF. Confira a pasta escolhida e o espaço livre em disco.',
    save: 'Não foi possível confirmar se os dados foram salvos. Mantenha o Masame aberto e confira o espaço livre em disco.', retry: 'Tentar novamente',
    reverted: 'A restauração falhou. O perfil anterior foi recuperado.', recovered: 'Perfil restaurado.',
    backup: 'O backup automático do perfil falhou.', close: 'Fechar',
  },
}

type Check = ProfileComparison & { source: ProfileSource }

function Inventory({ check }: { check: Check }) {
  const d = copy[lang] ?? copy.en, { current, backup, created, source } = check
  if (!current) return null
  const yes = (value: boolean) => value ? d.yes : d.no
  const rows = [
    [d.games, current.games.toLocaleString(lang), backup.games.toLocaleString(lang)],
    [d.reviews, current.reviews.toLocaleString(lang), backup.reviews.toLocaleString(lang)],
    [d.workshops, current.workshops, backup.workshops],
    [d.draft, yes(current.draft), yes(backup.draft)],
  ]
  return <>
    <h2><Seal /> {d.question}</h2>
    <p className="profile-date">{d[source]} · {new Date(created).toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' })}</p>
    {current.missing > 0 && <p id="profile-absent" className="profile-missing">{d.missing(current.missing)}</p>}
    <table aria-label={d.title}>
      <thead><tr><td /><th scope="col">{d.current}</th><th scope="col">{d.backupLabel}</th></tr></thead>
      <tbody>{rows.map(([label, here, there]) =>
        <tr key={label}><th scope="row">{label}</th><td>{here}</td><td>{there}</td></tr>)}</tbody>
    </table>
    <p id="profile-consequence">{d.replace} {d.recover}</p>
  </>
}

interface ProfilePanelProps {
  expanded?: boolean
  blockedBy?: 'online' | 'timed' | 'analysis'
  unsaved: boolean
  saveGame?: () => Promise<boolean>
}

export function ProfilePanel({ blockedBy, unsaved, saveGame, expanded = false }: ProfilePanelProps) {
  const d = copy[lang] ?? copy.en
  const disabled = !!blockedBy || unsaved
  const reason = blockedBy ? d[blockedBy] : saveGame ? d.unsaved : d.leave
  const [backups, setBackups] = useState<Backups>({ daily: false, previous: false })
  const [status, setStatus] = useState('')
  const [task, setTask] = useState<'export' | 'sgf' | ProfileSource | null>(null)
  const busy = !!task
  const [check, setCheck] = useState<Check | null>(null), [applying, setApplying] = useState(false)
  const modal = useRef<HTMLDialogElement>(null), cancel = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null), openFile = useRef<HTMLButtonElement>(null)
  const blocked = useRef(disabled)
  blocked.current = disabled
  const response = useRef<((restore: boolean) => void) | null>(null)
  const decide = (restore: boolean) => {
    response.current?.(restore)
    response.current = null
  }
  useEffect(() => {
    if (inTauri()) profileStatus().then(setBackups, () => {})
    return () => { response.current?.(false) }
  }, [])
  useLayoutEffect(() => {
    if (check) {
      modal.current?.scrollTo(0, 0)
      cancel.current?.focus({ preventScroll: true })
    }
    if (!busy && opener.current) {
      const button = opener.current.isConnected ? opener.current : openFile.current
      button?.focus({ preventScroll: true })
      opener.current = null
    }
  }, [check, busy])
  if (!inTauri()) return null
  const run = async (source: NonNullable<typeof task>, button: HTMLButtonElement) => {
    if (busy) return
    if (source === 'sgf') {
      if (blockedBy || !unsaved || !saveGame) return
    } else if (source !== 'export' && disabled) return
    opener.current = button
    setTask(source); setStatus('')
    modal.current?.showModal()
    try {
      if (source === 'sgf') {
        if (await saveGame?.()) setStatus(d.sgfDone)
      } else if (source === 'export') {
        if (await exportProfile(d.export)) setStatus(d.ok)
      } else {
        await flushWrites()
        const p = await inspectProfile(source, d.import)
        if (!p) return
        let applied = false
        try {
          if (!modal.current?.open) return
          const accepted = isMobile
            ? await askFirst(d.confirm(new Date(p.created).toLocaleString(lang), p.backup.games, p.backup.reviews), d.restore)
            : await new Promise<boolean>(resolve => {
                if (!p.current) throw new Error('profile_inventory_missing')
                response.current = resolve
                setCheck({ ...p, source })
              })
          if (!accepted || blocked.current || !modal.current?.open) return
          setCheck(null); setApplying(true)
          await applyProfile(p.digest)
          applied = true
        } finally {
          // Native apply consumes the preview. Release it here as well if the
          // player cancelled, the sheet was unmounted or flushing writes failed.
          if (!applied) await cancelPreview()
        }
      }
    } catch (e) {
      setStatus(source === 'sgf' ? d.sgfFail : (e as { code?: string })?.code === 'library_too_big' ? d.big : d.fail)
    }
    finally { modal.current?.close(); setCheck(null); setApplying(false); setTask(null) }
  }
  return <details className="profile-panel" open={expanded || undefined} onToggle={e => {
    if (e.currentTarget.open) profileStatus().then(setBackups, () => {})
  }}>
    <summary>{d.title}</summary>
    <p className="quiet">{d.info}</p>
    <div className="profile-actions">
      <button className="btn" disabled={busy} onClick={e => run('export', e.currentTarget)}>{d.export}</button>
      <button className="btn" ref={openFile} disabled={busy || disabled} onClick={e => run('file', e.currentTarget)}>{d.import}</button>
      {backups.daily && <button className="btn" disabled={busy || disabled} onClick={e => run('daily', e.currentTarget)}>{d.daily}</button>}
      {backups.beforeCoach && <button className="btn" disabled={busy || disabled} onClick={e => run('beforeCoach', e.currentTarget)}>
        {d.beforeCoach}</button>}
      {backups.previous && <button className="btn" disabled={busy || disabled} onClick={e => run('previous', e.currentTarget)}>{d.previous}</button>}
    </div>
    <p className="quiet">{disabled ? reason : d.detail}</p>
    {unsaved && !blockedBy && saveGame && <button className="link profile-save" disabled={busy}
      onClick={e => run('sgf', e.currentTarget)}>{d.saveGame}</button>}
    {status && <p className="say" role="status">{status}</p>}
    {/* Outside the zoomed side sheet so the viewport and text scale apply exactly once. */}
    {createPortal(<dialog ref={modal} className="profile-modal" aria-label={check ? d.question : d.title}
      aria-describedby={check?.current?.missing ? 'profile-absent profile-consequence' : check ? 'profile-consequence' : undefined}
      onCancel={e => { e.preventDefault(); decide(false) }} onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) decide(false) }
        // WebKit can skip every button on Tab. Only the two explicit choices
        // belong in the focus loop (just Cancel if restoring is blocked).
        if (e.key === 'Tab' && check) {
          e.preventDefault()
          const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')
          const index = Array.from(buttons).findIndex(b => b === document.activeElement)
          buttons[index === 0 && buttons.length > 1 ? 1 : 0]?.focus()
        }
      }}>
      {check ? <>
        <Inventory check={check} />
        {disabled && <p className="profile-missing">{reason}</p>}
        <div className="profile-confirm">
          <button className="btn" ref={cancel} onClick={() => decide(false)}>{d.cancel}</button>
          <button className="btn" disabled={disabled} onClick={() => decide(true)}>{d.accept}</button>
        </div>
      </> : <span role="status">{applying ? d.applying : task === 'sgf' ? d.saving : d.work}</span>}
    </dialog>, document.body)}
  </details>
}

export function DraftWarning() {
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    // The new row shortens the scrollable area. Keep the editor and its caret in view.
    const focused = document.activeElement
    if (focused?.closest('.folio')) focused.scrollIntoView({ block: 'nearest' })
  }, [])
  const title = failed ? ui('Échec de la nouvelle tentative', 'Could not save the draft', 'No se pudo guardar el borrador', 'Não foi possível salvar o rascunho', '草稿保存失败')
    : ui('Brouillon non enregistré', 'Draft not saved', 'Borrador sin guardar', 'Rascunho não salvo', '草稿尚未保存')
  return <div className="draft-warning" role="alert">
    <div><strong>{title}</strong>{ui('Exporte le SGF avant de fermer.', 'Export the SGF before closing.', 'Exporta el SGF antes de cerrar.', 'Exporte o SGF antes de fechar.', '请在关闭前导出 SGF。')}</div>
    <button type="button" onClick={e => {
      const button = e.currentTarget
      const next = button.closest('.card-in')?.querySelector<HTMLButtonElement>('.acts .act:last-child')
      const keyboard = e.detail === 0
      void flushWrites().then(() => {
        if (keyboard && document.activeElement === document.body) next?.focus({ preventScroll: true })
      }, () => setFailed(true))
    }}>{copy[lang].retry}</button>
  </div>
}

export function SaveWarning() {
  const warning = useSyncExternalStore(subscribeSave, saveWarning)
  if (!warning) return null
  const d = copy[lang] ?? copy.en
  return <div role="alert" style={{ position: 'fixed', zIndex: 300, bottom: 16, left: '50%', transform: 'translateX(-50%)',
    maxWidth: '85vw', padding: '12px 16px', borderRadius: 8, background: '#38291f', color: '#fff6df', fontSize: 14, lineHeight: 1.5 }}>
    {d[warning]}{' '}
    <button className="link" style={{ color: 'inherit' }} onClick={() => {
      if (warning === 'save') void flushWrites().then(() => warnSave(null), () => warnSave('save'))
      else warnSave(null)
    }}>{warning === 'save' ? d.retry : d.close}</button>
  </div>
}
