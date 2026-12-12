<?php
// Adventure of Dimensions — game master account control panel (included by auth.php only;
// server/.htaccess denies direct web access). Every action here needs a session token that belongs
// to an admin account (AOD_ADMINS); anything else gets {err:'denied'}. Password hashes, session
// tokens and raw saves are never sent.
//
//   {a:'gm_overview', token, prices?}  -> {ok, now, stats:{...}, list:[player...], log:[...]}
//        prices: {itemId: [price, tier, enhanceable 0|1]} from the game's item table (js/data.js ITEMS), used
//        for net worth = coins + bag + storage + equipment (price × count + coins spent at the smith on +N).
//   {a:'gm_player', token, id, prices?} -> {ok, p:{player..., days:[{day, secs, n}] (14), secs60, n60, devices}, log:[...]}
//   {a:'gm_act', token, id ('me' = my own account), op, pass?, confirm?} -> {ok, ...} | {err:'denied'|'limit'|'nouser'|'self'|'admin'|'badpass'|'confirm'|'state'}
//        op: approve | reject (pending only) | suspend | unsuspend | logout | password (GM-set or generated
//        temporary password, returned once as {pass}) | delete (confirm must equal the account name)
//        | restore (bak: a backup id from gm_player's p.backups, or 'prev' = the save before the last one; the
//        current save is kept as a 'restore' backup first, and the game window playing it stops at its next save)
//        | reset1 (the hero goes back to level 1 as a brand-new character of the same hero, name and Wardrobe style; a
//        'gmreset' backup is kept first so Restore can undo it; also allowed on the game master's own account)
//        | tp (x, y?, z: a spot in the world, or near: another account id = that player's spot) -> {ok, now: 1|0}
//        | heal (heals and revives a player who is in the game) | gift (coins 0-1000000, sp 0-100)
//        Players in the game get the change at once through their realm (lib.php aod_realm_push, event g:1); for a
//        player who is not in the game, tp and gift change the stored save instead (now: 0).
//        Every server-made save change gives the save a new owner starting 'gm' ('gmr' for reset1), so any open game
//        window of that player gets 'stale' (with by:'gm'|'gmreset') at its next save and reloads the changed hero.
//   {a:'gm_where', token} -> {ok, list:[{id, pid, user, realm, x, y, z, zn, lv}]}  everyone in the game right now

declare(strict_types=1);

const AOD_GM_ACTS = 150;  // game master changes per 10 minutes (teleports count too)

// A small summary of a save, kept in users.summ so the player list never has to parse whole saves.
function aod_summary(array $s): array
{
    $n = fn($v) => is_numeric($v) && is_finite((float)$v) ? (int)$v : 0;
    $items = [];
    $put = function ($e) use (&$items, $n) {
        if (!is_array($e) || !is_string($e['id'] ?? null) || strlen($e['id']) > 40) return;
        $items[] = [$e['id'], max(1, $n($e['n'] ?? 1)), max(0, min(10, $n($e['enh'] ?? 0)))];
    };
    foreach (['bag', 'stash'] as $k) if (is_array($s[$k] ?? null)) foreach (array_slice($s[$k], 0, 200) as $e) $put($e);
    if (is_array($s['equip'] ?? null)) foreach (['weapon', 'armor', 'accessory'] as $k) $put($s['equip'][$k] ?? null);
    $c = is_array($s['counts'] ?? null) ? $s['counts'] : [];
    $pet = is_array($s['pet'] ?? null) ? $s['pet'] : null;
    return [
        'nm' => is_string($s['name'] ?? null) ? mb_substr($s['name'], 0, 24) : '',
        'h' => is_string($s['hero'] ?? null) ? substr($s['hero'], 0, 16) : '',
        'lv' => $n($s['level'] ?? 1), 'st' => $n($s['step'] ?? 0), 'end' => !empty($s['ended']) ? 1 : 0,
        'co' => $n($s['coins'] ?? 0), 'pt' => $n($s['playTime'] ?? 0),
        'k' => $n($c['kills'] ?? 0), 'd' => $n($c['deaths'] ?? 0), 'ch' => $n($c['chests'] ?? 0), 'bo' => $n($c['bounties'] ?? 0),
        'el' => is_array($s['trials'] ?? null) ? count($s['trials']) : 0,
        'jo' => is_array($s['journal']['got'] ?? null) ? count($s['journal']['got']) : 0,
        'pet' => $pet ? [is_string($pet['kind'] ?? null) ? substr($pet['kind'], 0, 16) : '', $n($pet['lvl'] ?? 1)] : null,
        'it' => $items,
    ];
}

// net worth from a summary and the client's item table; enhancement adds what the smith charged (rpg.js enhCost)
function aod_worth(array $sm, array $prices): int
{
    $w = (int)($sm['co'] ?? 0);
    foreach ($sm['it'] ?? [] as [$id, $cnt, $enh]) {
        $p = $prices[$id] ?? null;
        if (!$p) continue;
        $w += $p[0] * $cnt;
        if ($enh > 0 && $p[2]) for ($l = 0; $l < $enh; $l++) $w += (int)round(25 * ($l + 1) * (1 + $p[1] * 0.6));
    }
    return $w;
}

function aod_prices($in): array
{
    $out = [];
    if (!is_array($in)) return $out;
    foreach (array_slice($in, 0, 3000, true) as $id => $v) {
        if (!is_string($id) || !preg_match('/^[A-Za-z0-9_]{1,40}$/', $id) || !is_array($v)) continue;
        $out[$id] = [max(0, min(10000000, (int)($v[0] ?? 0))), max(0, min(20, (int)($v[1] ?? 0))), !empty($v[2]) ? 1 : 0];
    }
    return $out;
}

function aod_gm_log(PDO $db, string $gm, string $act, string $target, string $info = ''): void
{
    $db->prepare('INSERT INTO gm_log (t, gm, act, target, info) VALUES (?, ?, ?, ?, ?)')->execute([time(), $gm, $act, $target, $info]);
}

function aod_gm_logs(PDO $db, ?string $target, int $n): array
{
    if ($target === null) { $q = $db->prepare('SELECT t, gm, act, target, info FROM gm_log ORDER BY id DESC LIMIT ?'); $q->execute([$n]); }
    else { $q = $db->prepare('SELECT t, gm, act, target, info FROM gm_log WHERE target = ? ORDER BY id DESC LIMIT ?'); $q->execute([$target, $n]); }
    return array_map(fn($r) => ['t' => (int)$r['t'], 'gm' => $r['gm'], 'act' => $r['act'], 'who' => $r['target'], 'info' => $r['info']], $q->fetchAll());
}

// the summary of one users row, built from its save the first time it is needed
function aod_row_summary(PDO $db, array $r): ?array
{
    if (is_string($r['summ'] ?? null) && $r['summ'] !== '') { $sm = json_decode($r['summ'], true); if (is_array($sm)) return $sm; }
    if (!isset($r['id'])) return null;
    $q = $db->prepare('SELECT save FROM users WHERE id = ?');
    $q->execute([$r['id']]);
    $s = json_decode((string)$q->fetchColumn(), true);
    if (!is_array($s)) return null;
    $sm = aod_summary($s);
    $db->prepare('UPDATE users SET summ = ? WHERE id = ?')->execute([json_encode($sm, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $r['id']]);
    return $sm;
}

const AOD_ONLINE = 180;   // seen this recently = in the game now (realm polls re-check the session every minute)

function aod_player_view(array $r, ?array $sm, array $prices, int $now): array
{
    $seen = $r['seen'] === null ? 0 : (int)$r['seen'];
    $on = $seen > $now - AOD_ONLINE && $r['status'] === 'ok' && (int)($r['dev'] ?? 1) > 0;
    $o = ['id' => (int)$r['id'], 'user' => $r['name'], 'status' => $r['status'], 'created' => (int)$r['created'], 'seen' => $seen,
        'online' => $on ? 1 : 0, 'realm' => $on && $r['realm'] !== null && (int)$r['realm_t'] > $now - 86400 ? (int)$r['realm'] : 0,
        'admin' => aod_is_admin($r['lname']) ? 1 : 0, 'saved' => $r['save_t'] === null ? 0 : (int)$r['save_t']];
    if ($sm) {
        $o += ['hero' => $sm['h'] ?? '', 'name' => $sm['nm'] ?? '', 'lv' => (int)($sm['lv'] ?? 1), 'step' => (int)($sm['st'] ?? 0), 'end' => (int)($sm['end'] ?? 0),
            'coins' => (int)($sm['co'] ?? 0), 'worth' => aod_worth($sm, $prices), 'kills' => (int)($sm['k'] ?? 0), 'deaths' => (int)($sm['d'] ?? 0),
            'play' => (int)($sm['pt'] ?? 0), 'chests' => (int)($sm['ch'] ?? 0), 'bounties' => (int)($sm['bo'] ?? 0), 'elems' => (int)($sm['el'] ?? 0), 'pet' => $sm['pet'] ?? null];
    }
    return $o;
}

function aod_gm(string $a, array $in, PDO $db): void
{
    $s = aod_session($in['token'] ?? null);
    if (!$s || !aod_is_admin($s['lname'])) aod_out(['err' => 'denied']);
    $now = time();
    $today = intdiv($now, 86400);
    $cols = 'id, name, lname, status, created, seen, realm, realm_t, save_t, summ, (SELECT COUNT(*) FROM sessions WHERE sessions.uid = users.id AND sessions.expires > ' . $now . ') AS dev';
    switch ($a) {
        case 'gm_overview': {
            $prices = aod_prices($in['prices'] ?? null);
            $rows = $db->query("SELECT $cols FROM users ORDER BY id LIMIT 5000")->fetchAll();
            $list = []; $bands = array_fill(0, 10, 0); $steps = []; $st = ['total' => 0, 'pending' => 0, 'suspended' => 0, 'now' => 0, 'day' => 0, 'week' => 0, 'month' => 0, 'new7' => 0];
            foreach ($rows as $r) {
                $sm = $r['save_t'] !== null ? aod_row_summary($db, $r) : null;
                $p = aod_player_view($r, $sm, $prices, $now);
                $list[] = $p;
                $st['total']++;
                if ($r['status'] === 'pending') $st['pending']++;
                if ($r['status'] === 'suspended') $st['suspended']++;
                if ($p['online']) $st['now']++;
                $seen = $p['seen'];
                if ($seen > $now - 86400) $st['day']++;
                if ($seen > $now - 7 * 86400) $st['week']++;
                if ($seen > $now - 30 * 86400) $st['month']++;
                if ($p['created'] > $now - 7 * 86400) $st['new7']++;
                if ($sm && $r['status'] !== 'pending' && !$p['admin']) {
                    $bands[min(9, intdiv(max(1, $p['lv']), 10))]++;
                    if (!$p['end']) $steps[$p['step']] = ($steps[$p['step']] ?? 0) + 1;
                }
            }
            arsort($steps);
            $top = [];
            foreach (array_slice($steps, 0, 12, true) as $k => $v) $top[] = [(int)$k, $v];
            // the last 14 days, all players: seconds, sessions and distinct players per day
            $q = $db->prepare('SELECT day, SUM(secs) secs, SUM(n) n, COUNT(*) players FROM activity WHERE day > ? GROUP BY day ORDER BY day');
            $q->execute([$today - 14]);
            $days = array_map(fn($r) => ['day' => (int)$r['day'], 'secs' => (int)$r['secs'], 'n' => (int)$r['n'], 'players' => (int)$r['players']], $q->fetchAll());
            $ts = array_sum(array_column($days, 'secs')); $tn = array_sum(array_column($days, 'n'));
            $st['avgSession'] = $tn ? (int)round($ts / $tn) : 0;
            $st['sessions14'] = $tn;
            $st['secs14'] = $ts;
            aod_out(['ok' => 1, 'now' => $now, 'today' => $today, 'stats' => $st, 'bands' => $bands, 'steps' => $top, 'days' => $days, 'list' => $list, 'log' => aod_gm_logs($db, null, 40)]);
        }
        case 'gm_player': {
            $id = (int)($in['id'] ?? 0);
            $q = $db->prepare("SELECT $cols FROM users WHERE id = ?");
            $q->execute([$id]);
            $r = $q->fetch();
            if (!$r) aod_out(['err' => 'nouser']);
            $sm = $r['save_t'] !== null ? aod_row_summary($db, $r) : null;
            $p = aod_player_view($r, $sm, aod_prices($in['prices'] ?? null), $now);
            $q = $db->prepare('SELECT day, secs, n FROM activity WHERE uid = ? AND day > ? ORDER BY day');
            $q->execute([$id, $today - 60]);
            $all = $q->fetchAll();
            $p['days'] = array_values(array_map(fn($r) => ['day' => (int)$r['day'], 'secs' => (int)$r['secs'], 'n' => (int)$r['n']], array_filter($all, fn($r) => (int)$r['day'] > $today - 14)));
            $p['secs60'] = array_sum(array_map(fn($r) => (int)$r['secs'], $all));
            $p['n60'] = array_sum(array_map(fn($r) => (int)$r['n'], $all));
            $p['active60'] = count($all);
            $p['devices'] = (int)$r['dev'];
            $p['backups'] = aod_backups($db, $id);
            aod_out(['ok' => 1, 'now' => $now, 'today' => $today, 'p' => $p, 'log' => aod_gm_logs($db, $r['name'], 20)]);
        }
        case 'gm_where': {
            $list = [];
            $q = $db->prepare('SELECT name FROM users WHERE id = ?');
            foreach (aod_realm_players() as $pid => $p) {
                if (!preg_match('/^p([0-9a-z]{1,12})$/', $pid, $m)) continue;
                $uid = (int)base_convert($m[1], 36, 10);
                $q->execute([$uid]);
                $nm = $q->fetchColumn();
                if ($nm === false) continue;
                $list[] = ['id' => $uid, 'pid' => $pid, 'user' => $nm] + $p;
            }
            aod_out(['ok' => 1, 'list' => $list]);
        }
        case 'gm_act': {
            $op = $in['op'] ?? '';
            if (!in_array($op, ['approve', 'reject', 'suspend', 'unsuspend', 'logout', 'password', 'delete', 'restore', 'reset1', 'tp', 'heal', 'gift'], true)) aod_out(['err' => 'bad']);
            if (aod_hits('gm:' . $s['lname'], 600) >= AOD_GM_ACTS) aod_out(['err' => 'limit']);
            $id = ($in['id'] ?? 0) === 'me' ? (int)$s['id'] : (int)($in['id'] ?? 0);
            $q = $db->prepare('SELECT id, name, lname, status FROM users WHERE id = ?');
            $q->execute([$id]);
            $u = $q->fetch();
            if (!$u) aod_out(['err' => 'nouser']);
            if ((int)$u['id'] === (int)$s['id'] && !in_array($op, ['logout', 'restore', 'reset1'], true)) aod_out(['err' => 'self']);
            if (in_array($op, ['reset1', 'tp', 'heal', 'gift'], true) && $u['status'] !== 'ok') aod_out(['err' => 'state']);
            if (aod_is_admin($u['lname']) && in_array($op, ['suspend', 'delete', 'password', 'reject'], true)) aod_out(['err' => 'admin']);
            aod_hit('gm:' . $s['lname']);
            $out = ['ok' => 1];
            switch ($op) {
                case 'approve':
                    $q = $db->prepare("UPDATE users SET status = 'ok' WHERE id = ? AND status = 'pending'"); $q->execute([$id]);
                    if (!$q->rowCount()) aod_out(['err' => 'state']);
                    break;
                case 'reject':
                    $q = $db->prepare("DELETE FROM users WHERE id = ? AND status = 'pending'"); $q->execute([$id]);
                    if (!$q->rowCount()) aod_out(['err' => 'state']);
                    $db->prepare('DELETE FROM activity WHERE uid = ?')->execute([$id]);
                    break;
                case 'suspend':
                    $q = $db->prepare("UPDATE users SET status = 'suspended' WHERE id = ? AND status = 'ok'"); $q->execute([$id]);
                    if (!$q->rowCount()) aod_out(['err' => 'state']);
                    // sessions end now; the realm relay drops the player at its next session check (within a minute)
                    $db->prepare('DELETE FROM sessions WHERE uid = ?')->execute([$id]);
                    break;
                case 'unsuspend':
                    $q = $db->prepare("UPDATE users SET status = 'ok' WHERE id = ? AND status = 'suspended'"); $q->execute([$id]);
                    if (!$q->rowCount()) aod_out(['err' => 'state']);
                    break;
                case 'logout':
                    $q = $db->prepare('DELETE FROM sessions WHERE uid = ?' . ((int)$u['id'] === (int)$s['id'] ? ' AND th <> ?' : ''));
                    $q->execute((int)$u['id'] === (int)$s['id'] ? [$id, $s['th']] : [$id]);
                    $out['n'] = $q->rowCount();
                    break;
                case 'password': {
                    $p = $in['pass'] ?? '';
                    if ($p === '' || $p === null) $p = aod_temp_pass();
                    if (!valid_pass($p)) aod_out(['err' => 'badpass']);
                    $db->prepare('UPDATE users SET pass = ? WHERE id = ?')->execute([hash_pass($p), $id]);
                    $db->prepare('DELETE FROM sessions WHERE uid = ?')->execute([$id]);
                    $out['pass'] = $p; // shown once to the game master; only the hash is stored
                    break;
                }
                case 'delete':
                    if (!is_string($in['confirm'] ?? null) || strtolower($in['confirm']) !== $u['lname']) aod_out(['err' => 'confirm']);
                    $db->prepare('DELETE FROM sessions WHERE uid = ?')->execute([$id]);
                    $db->prepare('DELETE FROM activity WHERE uid = ?')->execute([$id]);
                    $db->prepare('DELETE FROM save_bak WHERE uid = ?')->execute([$id]);
                    $db->prepare('DELETE FROM chars WHERE uid = ?')->execute([$id]);
                    $db->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
                    break;
                case 'restore': {
                    $bak = $in['bak'] ?? null;
                    if ($bak === 'prev') { $q = $db->prepare('SELECT save_prev AS save, save_prev_t AS t FROM users WHERE id = ?'); $q->execute([$id]); }
                    else { $q = $db->prepare('SELECT save, t FROM save_bak WHERE id = ? AND uid = ?'); $q->execute([(int)$bak, $id]); }
                    $b = $q->fetch();
                    $sv = $b && is_string($b['save']) ? json_decode($b['save'], true) : null;
                    if (!is_array($sv)) aod_out(['err' => 'nobak']);
                    $summ = json_encode(aod_summary($sv), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                    aod_save_backup($db, $id, 'restore');
                    // a new owner: the game window playing this hero gets 'stale' at its next save and reloads the restored hero
                    $db->prepare('UPDATE users SET save_prev = save, save_prev_t = save_t, save = ?, save_t = ?, summ = ?, save_rev = save_rev + 1, save_own = ? WHERE id = ?')
                        ->execute([$b['save'], time(), $summ, 'gm' . bin2hex(random_bytes(8)), $id]);
                    $info = 'from ' . gmdate('Y-m-d H:i', (int)($b['t'] ?? 0)) . ' UTC';
                    break;
                }
                case 'reset1': {
                    $q = $db->prepare('SELECT save FROM users WHERE id = ?');
                    $q->execute([$id]);
                    $sv = json_decode((string)$q->fetchColumn(), true);
                    if (!is_array($sv) || !is_string($sv['hero'] ?? null) || !preg_match('/^[a-z]{1,16}$/', $sv['hero'])) aod_out(['err' => 'nosave']);
                    // the game builds the rest (js/main.js: a save with gmReset starts a brand-new hero of this kind)
                    $fresh = ['v' => 2, 'gmReset' => time(), 'hero' => $sv['hero'], 'name' => is_string($sv['name'] ?? null) ? mb_substr($sv['name'], 0, 24) : $u['name'],
                        't' => time() * 1000];
                    if (is_array($sv['styles'] ?? null)) $fresh['styles'] = $sv['styles'];
                    $info = 'was level ' . (int)($sv['level'] ?? 1);
                    aod_gm_write_save($db, $id, $fresh, 'gmreset');
                    $out['now'] = aod_realm_push(aod_pid($id), ['t' => 'gmreset', 'by' => $s['name']], aod_pid((int)$s['id'])) ? 1 : 0;
                    break;
                }
                case 'tp': {
                    $near = $in['near'] ?? null;
                    if ($near !== null) {
                        $at = aod_realm_players()[aod_pid((int)$near)] ?? null;
                        if (!$at) aod_out(['err' => 'offline']);
                        [$x, $y, $z] = [$at['x'] + 1.5, $at['y'], $at['z'] + 1.0];
                        $q = $db->prepare('SELECT name FROM users WHERE id = ?'); $q->execute([(int)$near]);
                        $info = 'to ' . ($q->fetchColumn() ?: '?');
                    } else {
                        $f = fn($v, $lo, $hi, $def) => is_numeric($v) && is_finite((float)$v) ? max($lo, min($hi, round((float)$v, 2))) : $def;
                        $x = $f($in['x'] ?? null, 1, 1999, null); $z = $f($in['z'] ?? null, 1, 1999, null); // world v6: 2000 x 2000 $y = $f($in['y'] ?? null, 1, 78, 77);
                        if ($x === null || $z === null) aod_out(['err' => 'bad']);
                        $info = 'to ' . round($x) . ', ' . round($z) . (is_string($in['place'] ?? null) ? ' (' . aod_clean_text($in['place'], 40) . ')' : '');
                    }
                    $out['now'] = aod_realm_push(aod_pid($id), ['t' => 'gmtp', 'x' => $x, 'y' => $y, 'z' => $z, 'by' => $s['name']], aod_pid((int)$s['id'])) ? 1 : 0;
                    if (!$out['now'] && !aod_gm_edit_save($db, $id, function (array $sv) use ($x, $y, $z) { if (($sv['wv'] ?? 0) !== 6) { unset($sv['edits'], $sv['fog']); $sv['wv'] = 6; } $sv['x'] = $x; $sv['y'] = $y; $sv['z'] = $z; return $sv; })) aod_out(['err' => 'nosave']);
                    if (!$out['now']) $info .= ' (next time they play)';
                    break;
                }
                case 'heal':
                    if (!aod_realm_push(aod_pid($id), ['t' => 'gmheal', 'by' => $s['name']], aod_pid((int)$s['id']))) aod_out(['err' => 'offline']);
                    $out['now'] = 1;
                    break;
                case 'gift': {
                    $coins = is_numeric($in['coins'] ?? null) ? max(0, min(1000000, (int)$in['coins'])) : 0;
                    $sp = is_numeric($in['sp'] ?? null) ? max(0, min(100, (int)$in['sp'])) : 0;
                    if (!$coins && !$sp) aod_out(['err' => 'bad']);
                    $info = trim(($coins ? $coins . ' coins ' : '') . ($sp ? $sp . ' SP' : ''));
                    $out['now'] = aod_realm_push(aod_pid($id), ['t' => 'gmgift', 'coins' => $coins, 'sp' => $sp, 'by' => $s['name']], aod_pid((int)$s['id'])) ? 1 : 0;
                    if (!$out['now'] && !aod_gm_edit_save($db, $id, function (array $sv) use ($coins, $sp) { $sv['coins'] = (int)($sv['coins'] ?? 0) + $coins; $sv['sp'] = (int)($sv['sp'] ?? 0) + $sp; return $sv; })) aod_out(['err' => 'nosave']);
                    if (!$out['now']) $info .= ' (next time they play)';
                    break;
                }
            }
            aod_gm_log($db, $s['name'], $op, $u['name'], $op === 'delete' || $op === 'reject' ? 'was ' . $u['status'] : ($info ?? ''));
            aod_out($out);
        }
    }
    aod_out(['err' => 'bad']);
}

// The game master replaces a stored save (reset1, or a change for a player who is not in the game). The old save is
// kept (save_prev, and a save_bak copy of kind $bak if given) and the save gets a new owner starting 'gm', so a game
// window still open with the old hero cannot write over it: it gets 'stale' and reloads (see auth.php 'save').
function aod_gm_write_save(PDO $db, int $id, array $sv, ?string $bak): void
{
    $sv['t'] = time() * 1000;
    $j = json_encode($sv, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $summ = json_encode(aod_summary($sv), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $db->exec('BEGIN IMMEDIATE');
    try {
        if ($bak !== null) aod_save_backup($db, $id, $bak);
        $db->prepare('UPDATE users SET save_prev = save, save_prev_t = save_t, save = ?, save_t = ?, summ = ?, save_rev = save_rev + 1, save_own = ? WHERE id = ?')
            ->execute([$j, time(), $summ, ($bak === 'gmreset' ? 'gmr' : 'gm') . bin2hex(random_bytes(8)), $id]);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        try { $db->exec('ROLLBACK'); } catch (Throwable $e2) { /* not in a transaction */ }
        throw $e;
    }
}
// changes a few fields of a stored save (false when there is none)
function aod_gm_edit_save(PDO $db, int $id, callable $fn): bool
{
    $q = $db->prepare('SELECT save FROM users WHERE id = ?');
    $q->execute([$id]);
    $sv = json_decode((string)$q->fetchColumn(), true);
    if (!is_array($sv) || ($sv['v'] ?? 0) !== 2) return false;
    aod_gm_write_save($db, $id, $fn($sv), null);
    return true;
}

// the copies of a hero the game master can go back to: save_bak rows (newest first) and the save before the last one
function aod_backups(PDO $db, int $uid): array
{
    $out = [];
    $q = $db->prepare('SELECT id, kind, t, save FROM save_bak WHERE uid = ? ORDER BY t DESC LIMIT 40');
    $q->execute([$uid]);
    foreach ($q->fetchAll() as $r) {
        $sv = json_decode((string)$r['save'], true);
        $sm = is_array($sv) ? aod_summary($sv) : [];
        $out[] = ['id' => (int)$r['id'], 'kind' => $r['kind'], 't' => (int)$r['t'], 'lv' => (int)($sm['lv'] ?? 0), 'step' => (int)($sm['st'] ?? 0), 'end' => (int)($sm['end'] ?? 0), 'hero' => $sm['h'] ?? '', 'pt' => (int)($sm['pt'] ?? 0)];
    }
    $q = $db->prepare('SELECT save_prev, save_prev_t FROM users WHERE id = ?');
    $q->execute([$uid]);
    $r = $q->fetch();
    if ($r && is_string($r['save_prev'])) {
        $sv = json_decode($r['save_prev'], true);
        if (is_array($sv)) { $sm = aod_summary($sv); $out[] = ['id' => 'prev', 'kind' => 'prev', 't' => (int)$r['save_prev_t'], 'lv' => (int)$sm['lv'], 'step' => (int)$sm['st'], 'end' => (int)$sm['end'], 'hero' => $sm['h'], 'pt' => (int)$sm['pt']]; }
    }
    return $out;
}

// an easy temporary password for a child to type: word + 4 digits (about 2^20 choices; it is changed after login)
function aod_temp_pass(): string
{
    $w = ['apple', 'maple', 'river', 'tiger', 'cloud', 'comet', 'dragon', 'forest', 'lemon', 'meadow', 'otter', 'pebble', 'rocket', 'sunny', 'tulip', 'violet', 'willow', 'zebra', 'acorn', 'badger', 'cactus', 'dolphin', 'ember', 'falcon', 'garnet', 'harbor', 'island', 'jungle', 'koala', 'lantern', 'mango', 'nectar'];
    return $w[random_int(0, count($w) - 1)] . '-' . str_pad((string)random_int(0, 9999), 4, '0', STR_PAD_LEFT);
}
