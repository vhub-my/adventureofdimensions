<?php
// Adventure of Dimensions — tiny room relay for co-op play (up to 4 players per room).
// Each client POSTs its own state + outgoing events a few times a second and
// receives the other players' states and any new events.
header('Content-Type: application/json');
header('Cache-Control: no-store');

const MAX_PLAYERS = 4;
const TIMEOUT = 10.0; // seconds without a ping before a player is dropped

function out($a) { echo json_encode($a); exit; }

$room = $_GET['room'] ?? ''; $id = $_GET['id'] ?? '';
if (!is_string($room) || !is_string($id)) out(['err' => 'bad']);
$room = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $room));
$id = preg_replace('/[^A-Za-z0-9]/', '', $id);
$since = intval($_GET['since'] ?? -1);
if (strlen($room) < 3 || strlen($room) > 8 || strlen($id) < 4 || strlen($id) > 16) out(['err' => 'bad']);

$raw = file_get_contents('php://input');
if (strlen($raw) > 200000) out(['err' => 'big']);
$in = json_decode($raw, true);
if (!is_array($in)) $in = [];

$dir = __DIR__ . '/rooms';
if (!is_dir($dir)) {
    @mkdir($dir, 0755);
    @file_put_contents($dir . '/.htaccess', "Require all denied\n");
    @file_put_contents($dir . '/index.html', '');
}
$file = $dir . '/' . $room . '.json';
$now = microtime(true);

// occasional cleanup of stale rooms
if (!empty($in['create'])) {
    foreach (glob($dir . '/*.json') ?: [] as $f) if (@filemtime($f) < time() - 3600) @unlink($f);
}

if (empty($in['create']) && !file_exists($file)) out(['err' => 'noroom']);
$fp = @fopen($file, 'c+');
if (!$fp) out(['err' => 'io']);
flock($fp, LOCK_EX);
$txt = stream_get_contents($fp);
$d = $txt ? json_decode($txt, true) : null;
if (!is_array($d)) $d = ['seq' => 0, 'p' => [], 'ev' => []];

foreach ($d['p'] as $k => $v) if ($now - $v['t'] > TIMEOUT) unset($d['p'][$k]);

$err = null;
if (!isset($d['p'][$id])) {
    if (!empty($in['create'])) {
        if (count($d['p']) > 0) $err = 'exists';
        else $d = ['seq' => 0, 'p' => [], 'ev' => []];
    } elseif (count($d['p']) === 0) $err = 'noroom';
    elseif (count($d['p']) >= MAX_PLAYERS) $err = 'full';
}
if ($err) { flock($fp, LOCK_UN); fclose($fp); out(['err' => $err]); }

if (!empty($in['leave'])) unset($d['p'][$id]);
else {
    $st = $in['s'] ?? null;
    if (strlen(json_encode($st)) > 20000) $st = null;
    $d['p'][$id] = ['t' => $now, 's' => $st];
}

if (!empty($in['ev']) && is_array($in['ev'])) {
    foreach (array_slice($in['ev'], 0, 80) as $e) { if (strlen(json_encode($e)) > 2000) continue; $d['seq']++; $d['ev'][] = ['n' => $d['seq'], 'f' => $id, 'd' => $e]; }
    if (count($d['ev']) > 300) $d['ev'] = array_slice($d['ev'], -300);
}

$ev = [];
if ($since >= 0) foreach ($d['ev'] as $e) if ($e['n'] > $since && $e['f'] !== $id) $ev[] = $e;
$players = [];
foreach ($d['p'] as $k => $v) if ($k !== $id) $players[$k] = $v['s'];

ftruncate($fp, 0); rewind($fp);
fwrite($fp, json_encode($d));
fflush($fp); flock($fp, LOCK_UN); fclose($fp);

out(['ok' => 1, 'n' => $d['seq'], 'p' => (object)$players, 'ev' => $ev]);
