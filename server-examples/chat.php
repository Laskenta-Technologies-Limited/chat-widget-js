<?php
/*
 * Minimal PHP backend for shared hosting. Keeps your API key on the server.
 * Upload next to your site and set data-endpoint="/chat.php" on the widget.
 * Put your key in an environment variable or in a config file outside public_html.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$apiKey = getenv('LLM_API_KEY') ?: '';
$baseUrl = getenv('LLM_BASE_URL') ?: 'https://api.openai.com/v1';
$model = getenv('LLM_MODEL') ?: 'gpt-4o-mini';
$systemPrompt = 'You are a friendly, concise support assistant for our business.';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'POST only']);
    exit;
}

$input = json_decode((string) file_get_contents('php://input'), true) ?: [];
$message = mb_substr(trim((string) ($input['message'] ?? '')), 0, 4000);
if ($message === '') {
    http_response_code(422);
    echo json_encode(['error' => 'Message is required']);
    exit;
}

$history = array_values(array_filter(
    array_slice($input['history'] ?? [], -20),
    fn ($m) => in_array($m['role'] ?? '', ['user', 'assistant'], true) && is_string($m['content'] ?? null)
));
$messages = array_merge([['role' => 'system', 'content' => $systemPrompt]], $history, [['role' => 'user', 'content' => $message]]);

$ch = curl_init(rtrim($baseUrl, '/') . '/chat/completions');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 60,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $apiKey],
    CURLOPT_POSTFIELDS => json_encode(['model' => $model, 'messages' => $messages]),
]);
$response = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($response === false || $status >= 400) {
    http_response_code(502);
    echo json_encode(['error' => 'Assistant unavailable']);
    exit;
}

$data = json_decode($response, true);
echo json_encode(['reply' => $data['choices'][0]['message']['content'] ?? '']);
