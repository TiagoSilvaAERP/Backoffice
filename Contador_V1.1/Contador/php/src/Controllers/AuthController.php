<?php
namespace Controllers;

use Database\Connection;

/*
 * AuthController — autenticação de utilizadores
 * 
 * Rotas:
 * POST /api/auth/login   → login($payload)  - autentica utilizador
 * POST /api/auth/logout  → logout()         - termina sessão
 * GET /api/auth/me       → me()            - dados do utilizador actual
 */
class AuthController
{
    /**
     * login() — autentica utilizador com username e password
     * 
     * Payload esperado: {"username":"admin","password":"senha"}
     * Retorno: {"id":1,"username":"admin","role":"admin"} ou erro 401
     */
    public function login($payload)
    {
        // O payload pode vir do Router ou do body; aqui normalizamos a entrada.
        // Se não receber payload por parâmetro, tenta JSON no body ou $_POST
        if ($payload === null) {
            $payload = json_decode(file_get_contents('php://input'), true);
            if (!is_array($payload) || empty($payload)) $payload = $_POST ?? [];
        }

        error_log('[AUTH] payload: '.json_encode($payload));

        header('Content-Type: application/json; charset=utf-8');
    
        
        
        // Validação simples
        if (empty($payload['username']) || empty($payload['password'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Username e password obrigatórios']);
            return;
        }
        
        $username = trim($payload['username']);
        $password = trim($payload['password']);
        
        try {
            // Busca utilizador na BD
            $stmt = Connection::query(
                'SELECT id, username, password, role FROM utilizadores WHERE username = :username LIMIT 1',
                ['username' => $username]
            );
            
            $user = $stmt->fetch(\PDO::FETCH_ASSOC);
            
            // Se não encontrou, retorna 401
            if (!$user) {
                http_response_code(401);
                echo json_encode(['error' => 'Credenciais inválidas']);
                return;
            }
            
            // Verifica password (usa password_verify para segurança)
            // Se a BD tiver password simples, comparar directamente: $password === $user['password']
            // Para produção: usar bcrypt com password_hash() e password_verify()
            error_log('[AUTH] password_in=' . $password . ' len=' . strlen($password));
            error_log('[AUTH] db_password=' . $user['password'] . ' len=' . strlen($user['password']));
            if (!password_verify($password, $user['password'])) {
                http_response_code(401);
                echo json_encode(['error' => 'Credenciais inválidas']);
                return;
            }
            /*if (!password_verify($password, $user['password'])) {
                http_response_code(401);
                echo json_encode(['error' => 'Credenciais inválidas']);
                return;
            }*/
            
            // Inicia sessão (cria cookie seguro)
            // Só uma vez por script
            if (session_status() === PHP_SESSION_NONE) {
                session_start();
            }
            
            // Armazena dados do utilizador na sessão
            $_SESSION['user'] = [
                'id' => $user['id'],
                'username' => $user['username'],
                'role' => $user['role']
            ];
            
            // Retorna dados (sem password!)
            http_response_code(200);
            echo json_encode([
                'id' => $user['id'],
                'username' => $user['username'],
                'role' => $user['role'],
                'message' => 'Login bem-sucedido'
            ]);
            
        } catch (\Exception $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Erro ao autenticar', 'message' => $e->getMessage()]);
        }
    }

    /**
     * logout() — termina a sessão do utilizador
     * 
     * Retorno: {"message":"Logout bem-sucedido"}
     */
    public function logout()
    {
        header('Content-Type: application/json; charset=utf-8');
        
        // Se houver sessão, destroi-a
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
        
        session_destroy();
        
        http_response_code(200);
        echo json_encode(['message' => 'Logout bem-sucedido']);
    }

    /**
     * me() — retorna dados do utilizador logado
     * 
     * Retorno: {"id":1,"username":"admin",...} ou 401 se não autenticado
     */
    public function me()
    {
        header('Content-Type: application/json; charset=utf-8');
        
        // Inicia sessão se não existe
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
        
        // Verifica se está autenticado
        if (!isset($_SESSION['user'])) {
            http_response_code(401);
            echo json_encode(['error' => 'Não autenticado']);
            return;
        }
        
        http_response_code(200);
        echo json_encode($_SESSION['user']);
    }
}
?>