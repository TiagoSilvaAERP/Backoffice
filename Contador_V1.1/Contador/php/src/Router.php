<?php
// Router simples — interpreta requisições HTTP, dispatch para APIs ou ficheiros estáticos
// Coloque este ficheiro em php/src/Router.php

class Router
{
    // Pasta pública (ficheiros HTML, CSS, JS)
    private $publicDir;

    public function __construct()
    {
        // publicDir = pasta 'public' (um nível acima de src)
        $this->publicDir = dirname(__DIR__) . '/public';
    }

    // Main dispatcher — chamado por index.php
    public function dispatch()
    {
        session_start();

        // Parse URL: extrai o caminho (ex: /api/partidos ou /admin/index.html)
        $uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
        $method = $_SERVER['REQUEST_METHOD'];

        // Support for method override when DELETE/PATCH is not directly allowed
        if ($method === 'POST') {
            $overrideMethod = null;
            if (isset($_POST['_method'])) {
                $overrideMethod = $_POST['_method'];
            } elseif (isset($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
                $overrideMethod = $_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'];
            }

            if ($overrideMethod) {
                $method = strtoupper($overrideMethod);
            }
        }

        // Normaliza caminho: /api/partidos/ -> /api/partidos
        $path = '/' . trim($uri, '/');

        $user = $_SESSION['user'] ?? null;
        $role = $user['role'] ?? 'guest';

        if (str_starts_with($path, '/admin') && $role !== 'admin') {
            $this->renderErrorPage(403, 'Acesso negado', 'Não tens permissões para abrir esta área.', 'Faz login com uma conta autorizada para continuar.');
            return;
        }

        if (str_starts_with($path, '/backend') && !in_array($role, ['admin', 'mesa'], true)) {
            $this->renderErrorPage(403, 'Acesso negado', 'Não tens permissões para abrir esta área.', 'Faz login com uma conta autorizada para continuar.');
            return;
        }
        
        // DEBUG: descomenta para ver no log
        // error_log("Router: $method $path");

        // ROTA 1: API — tudo o que começa por /api/ é entregue aos controllers PHP.
        if (strpos($path, '/api/') === 0) {
            $this->handleApi($path, $method);
            return;
        }

        // ROTA 2: Ficheiros estáticos — procura no public
        $file = $this->publicDir . $path;
        $fileReal = realpath($file);

        // Segurança: garante que o ficheiro está dentro da pasta public
        // (evita acesso a fora com /../../etc/passwd)
        if ($fileReal && strpos($fileReal, realpath($this->publicDir)) === 0 && is_file($fileReal)) {
            header('Content-Type: ' . mime_content_type($fileReal));
            readfile($fileReal);
            return;
        }

        // Se é pasta e existe index.html, serve index.html
        if (is_dir($fileReal) && is_file($fileReal . '/index.html')) {
            header('Content-Type: text/html; charset=utf-8');
            readfile($fileReal . '/index.html');
            return;
        }

        // ROTA 3: Fallback — serve /public/index.html (SPA)
        $indexFallback = $this->publicDir . '/index.html';
        if (is_file($indexFallback) && !preg_match('#\.(js|css|jpg|png|gif|ico|svg)$#i', $path)) {
            $this->renderErrorPage(404, 'Página não encontrada', 'A rota pedida não existe ou foi movida.', 'Confirma o endereço e tenta novamente.');
            return;
        }

        // Nenhuma rota encontrada -> 404
        $this->renderErrorPage(404, 'Página não encontrada', 'A rota pedida não existe ou foi movida.', 'Confirma o endereço e tenta novamente.');
    }

    private function handleApi(string $path, string $method)
    {
        // Parse: /api/partidos/5 -> resource='partidos', action='5' (id)
        //        /api/auth/login -> resource='auth', action='login'
        $parts = explode('/', trim($path, '/'));
        $resource = $parts[1] ?? null;
        $action = $parts[2] ?? null;
        $id = $parts[3] ?? null;

        if (!$resource) {
            http_response_code(400);
            echo json_encode(['error' => 'Recurso inválido']);
            return;
        }

        $controllerClass = 'Controllers\\' . ucfirst($resource) . 'Controller';

        if (!class_exists($controllerClass)) {
            http_response_code(404);
            echo json_encode(['error' => "Controller '$controllerClass' não encontrado", 'resource' => $resource]);
            return;
        }

        $controller = new $controllerClass();

        try {
            if ($method === 'GET') {
                if ($action && is_numeric($action)) {
                    $controller->get($action);
                } elseif ($action && method_exists($controller, $action)) {
                    $controller->$action();
                } else {
                    $controller->getAll();
                }
            } elseif ($method === 'POST') {
                $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
                if (strpos($contentType, 'multipart/form-data') !== false) {
                    $payload = $_POST;
                } else {
                    $payload = json_decode(file_get_contents('php://input'), true);
                }
                
                if ($action && method_exists($controller, $action)) {
                    $controller->$action($payload);
                } else {
                    $controller->create($payload);
                }
            } elseif ($method === 'PUT' || $method === 'PATCH') {
                $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
                if (strpos($contentType, 'multipart/form-data') !== false) {
                    $payload = $_POST;
                } else {
                    $payload = json_decode(file_get_contents('php://input'), true);
                }
                if ($action && is_numeric($action)) {
                    $controller->update($action, $payload);
                } elseif ($action && method_exists($controller, $action)) {
                    $controller->$action($id, $payload);
                } else {
                    $controller->update($id, $payload);
                }
            } elseif ($method === 'DELETE') {
                if ($action && is_numeric($action)) {
                    $controller->delete($action);
                } elseif ($action && method_exists($controller, $action)) {
                    $controller->$action($id);
                } else {
                    $controller->delete($id);
                }
            } else {
                http_response_code(405);
                echo json_encode(['error' => 'Método não permitido']);
            }
        } catch (\Exception $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Erro no controller', 'message' => $e->getMessage()]);
        }
    }

    private function renderErrorPage(int $statusCode, string $title, string $message, string $details): void
    {
        http_response_code($statusCode);

        $templatePath = $this->publicDir . '/index.html';
        if (is_file($templatePath)) {
            $html = file_get_contents($templatePath);
            $html = str_replace(
                ['404', 'Algo de errado não está certo', 'A página que procuraste não foi encontrada ou a rota deixou de responder corretamente.', 'Isto pode acontecer por uma rota inválida, um ficheiro em falta ou uma falha inesperada no servidor.'],
                [
                    (string) $statusCode,
                    htmlspecialchars($title, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'),
                    htmlspecialchars($message, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'),
                    htmlspecialchars($details, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'),
                ],
                $html
            );

            header('Content-Type: text/html; charset=utf-8');
            echo $html;
            return;
        }

        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . '</title></head><body><h1>' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . '</h1><p>' . htmlspecialchars($message, ENT_QUOTES, 'UTF-8') . '</p><p>' . htmlspecialchars($details, ENT_QUOTES, 'UTF-8') . '</p></body></html>';
    }
}