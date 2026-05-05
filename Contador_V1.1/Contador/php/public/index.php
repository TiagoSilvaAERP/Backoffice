<?php
// Entry point público — carrega .env, configura DB e delega ao Router.
// Coloque este ficheiro em php/public/index.php

// Paths — em Docker, o layout é:
// /var/www/html = public (./php/public)
// /var/www/src  = src    (./php/src)
// /var/www/database = database (./php/database)
define('PUBLIC_DIR', __DIR__);
define('SRC_DIR', '/var/www/src');
define('DATABASE_DIR', '/var/www/database');

// Carrega .env simples (procura .env na raiz do projeto)
$envPath = '/var/www/.env'; // Raiz do projeto em container
if (file_exists($envPath)) {
    foreach (file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        if (strpos($line, '#') === 0) continue; // ignora comentários
        if (strpos($line, '=') === false) continue;
        [$k, $v] = explode('=', $line, 2);
        putenv(trim($k) . '=' . trim($v));
    }
}

// Autoloader simples: mapeia namespaces/pastas para /var/www/src
spl_autoload_register(function ($class) {
    $classPath = str_replace('\\', '/', $class);
    $file = SRC_DIR . '/' . $classPath . '.php';
    // Suporte a classes sem namespace localizadas em src/
    if (!file_exists($file)) {
        $alt = SRC_DIR . '/' . $class . '.php';
        if (file_exists($alt)) $file = $alt;
    }
    if (file_exists($file)) require_once $file;
});

// Garante a existência da pasta database e do ficheiro SQLite
if (!is_dir(DATABASE_DIR)) @mkdir(DATABASE_DIR, 0755, true);

$dbPath = getenv('DB_PATH') ?: (DATABASE_DIR . '/database.sqlite');
if (!file_exists($dbPath)) {
    // tenta criar o ficheiro (pode falhar por permissões)
    @touch($dbPath);
}

// Se houver a classe Database\Connection, define caminho e inicializa esquema
if (class_exists('Database\\Connection')) {
    if (method_exists('Database\\Connection', 'setPath')) {
        \Database\Connection::setPath($dbPath);
    }
    if (method_exists('Database\\Connection', 'init')) {
        \Database\Connection::init();
    }
}

register_shutdown_function(function () {
    $error = error_get_last();
    if (!$error) {
        return;
    }

    $fatalTypes = [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR];
    if (!in_array($error['type'], $fatalTypes, true)) {
        return;
    }

    if (headers_sent()) {
        return;
    }

    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    if (str_starts_with($requestPath, '/api/')) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'error' => 'Erro fatal no servidor',
            'message' => 'A aplicação encontrou um erro inesperado.',
        ]);
        return;
    }

    $templatePath = PUBLIC_DIR . '/index.html';
    if (is_file($templatePath)) {
        $html = file_get_contents($templatePath);
        $html = str_replace(
            ['404', 'Algo de errado não está certo', 'A página que procuraste não foi encontrada ou a rota deixou de responder corretamente.', 'Isto pode acontecer por uma rota inválida, um ficheiro em falta ou uma falha inesperada no servidor.'],
            ['500', 'O servidor encontrou um erro', 'A aplicação encontrou um problema inesperado ao processar o pedido.', 'Recarrega a página dentro de momentos. Se continuar, há um erro no backend.'],
            $html
        );

        http_response_code(500);
        header('Content-Type: text/html; charset=utf-8');
        echo $html;
        return;
    }

    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo "O servidor encontrou um erro inesperado.";
});

// Dispatcher: usa Router (implementação futura em php/src/Router.php)
if (class_exists('Router')) {
    $router = new Router();
    $router->dispatch();
    exit;
}

// Fallback: se não houver Router, mostra uma mensagem simples (útil para debug)
http_response_code(200);
header('Content-Type: text/plain; charset=utf-8');
echo "Aplicação PHP pronta. Router não encontrado. Próximo passo: implementar php/src/Router.php\n";