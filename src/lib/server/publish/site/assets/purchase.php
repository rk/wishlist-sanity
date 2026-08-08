<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function respond(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_THROW_ON_ERROR);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Method not allowed']);
}

$itemId = filter_input(INPUT_POST, 'item_id', FILTER_VALIDATE_INT);
if ($itemId === false || $itemId === null || $itemId < 1) {
    respond(400, ['ok' => false, 'error' => 'Invalid item_id']);
}

$title = trim((string) ($_POST['title'] ?? ''));

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
    $forwarded = explode(',', (string) $_SERVER['HTTP_X_FORWARDED_FOR']);
    $ip = trim($forwarded[0]) ?: $ip;
}

$record = [
    'purchased_at' => gmdate('c'),
    'ip' => $ip,
    'item_id' => $itemId,
];

if ($title !== '') {
    $record['title'] = $title;
}

$line = json_encode($record, JSON_THROW_ON_ERROR) . "\n";
$logPath = __DIR__ . '/purchases.jsonl';

if (file_put_contents($logPath, $line, FILE_APPEND | LOCK_EX) === false) {
    respond(500, ['ok' => false, 'error' => 'Could not write purchase log']);
}

respond(200, ['ok' => true]);
