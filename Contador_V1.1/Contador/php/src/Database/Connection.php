<?php
namespace Database;

/*
 * Connection — wrapper PDO para SQLite
 * 
 * Funcionalidades:
 * - Singleton pattern: apenas uma conexão por execução
 * - Suporte a queries preparadas (seguro contra SQL injection)
 * - init() cria tabelas automaticamente na primeira execução
 * - Integração com variáveis de ambiente
 */
class Connection
{
    // Singleton: única instância de PDO
    private static $pdo = null;
    
    // Caminho customizado (opcional)
    private static $path = null;

    // Define o caminho do ficheiro SQLite (deve ser chamado antes de getInstance)
    public static function setPath(string $dbPath)
    {
        self::$path = $dbPath;
    }

    // Obtém o caminho do ficheiro SQLite
    private static function getPath()
    {
        // Prioridade: 
        // 1. Caminho definido por setPath()
        // 2. Variável de ambiente DB_PATH
        // 3. Padrão: /var/www/database/database.sqlite
        if (self::$path) return self::$path;
        
        $env = getenv('DB_PATH');
        return $env ?: '/var/www/database/database.sqlite';
    }

    /**
     * getInstance() — retorna a conexão PDO
     * 
     * Primeira chamada: conecta ao SQLite e configura comportamento de erro
     * Chamadas posteriores: retorna conexão existente (singleton)
     */
    public static function getInstance(): \PDO
    {
        if (self::$pdo === null) {
            $dbPath = self::getPath();
            
            // DSN (Data Source Name) para SQLite
            // Formato: sqlite:/caminho/para/database.sqlite
            $dsn = 'sqlite:' . $dbPath;
            
            // Conecta ao SQLite
            // Se o ficheiro não existir, é criado automaticamente
            self::$pdo = new \PDO($dsn);
            
            // Configura modo de erro para Exception
            // Isto faz com que erros lancem exceções em vez de silenciosamente falharem
            self::$pdo->setAttribute(\PDO::ATTR_ERRMODE, \PDO::ERRMODE_EXCEPTION);
        }
        return self::$pdo;
    }

    /**
     * query() — executa uma query SQL preparada
     * 
     * Uso:
     *   $stmt = Connection::query('SELECT * FROM partidos WHERE id = :id', ['id' => 1]);
     *   $row = $stmt->fetch(\PDO::FETCH_ASSOC);
     * 
     * Benefícios:
     * - Seguro contra SQL injection (parâmetros separados)
     * - Reutilizável (prepared statement)
     */
    public static function query(string $sql, array $params = [])
    {
        $stmt = self::getInstance()->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    }

    /**
     * init() — cria as tabelas do esquema se não existirem
     * 
     * Executar uma única vez no startup (index.php o faz automaticamente)
     */
    public static function init()
    {
        $db = self::getInstance();

        // ===== TABELA: ENTIDADES =====
        // Armazena as entidades e tempos de intervenção
        $db->exec("CREATE TABLE IF NOT EXISTS partidos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL UNIQUE,           -- Ex: 'PSD', 'PS', 'CHEGA'
            abreviacao TEXT,                      -- Ex: 'PSD', 'PS'
            logo TEXT,                            -- URL ou caminho da logo
            nota TEXT                            -- Informação adicional (opcional)
        )");

        // ===== TABELA: TEMAS =====
        // Armazena os temas/assuntos de discussão
        $db->exec("CREATE TABLE IF NOT EXISTS temas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titulo TEXT NOT NULL,                 -- Ex: 'Saúde'
            nota TEXT                            -- Informação adicional (opcional)
        )");

         // ===== TABELA: TEMPO =====
        // Armazena o tempo de Fala do sistema (20min, 10min, etc)
        $db->exec("CREATE TABLE IF NOT EXISTS tempos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            id_partido INTEGER NOT NULL,          -- Partido que tem a palavra
            id_tema INTEGER NOT NULL,             -- Tema da discussão
            tempo INTEGER,                        -- Em segundos
            FOREIGN KEY (id_partido) REFERENCES partidos(id),
            FOREIGN KEY (id_tema) REFERENCES temas(id) 
        )");

        // ===== TABELA: UTILIZADORES =====
        // Armazena utilizadores do sistema (admin, mesa, etc)
        $db->exec("CREATE TABLE IF NOT EXISTS utilizadores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,       -- Ex: 'admin', 'mesa', 'gestor'
            password TEXT NOT NULL,              -- Hash bcrypt (nunca texto simples!)
            role TEXT NOT NULL,                  -- 'admin', 'mesa'
            nota TEXT                            -- Informação adicional (opcional)
        )");

        // NOVO CÓDIGO AQUI: Inserir usuários padrão se a tabela estiver vazia
        $check = $db->query("SELECT COUNT(*) FROM utilizadores")->fetchColumn();
        if ($check == 0) {
            $passAdmin = password_hash('admin123', PASSWORD_BCRYPT);
            $passMesa = password_hash('mesa123', PASSWORD_BCRYPT);
            
            $db->exec("INSERT INTO utilizadores (username, password, role) VALUES ('admin', '$passAdmin', 'admin')");
            $db->exec("INSERT INTO utilizadores (username, password, role) VALUES ('mesa', '$passMesa', 'mesa')");
            
            error_log('[Database] Usuários padrão (admin/mesa) criados com sucesso.');
        }

        // ===== TABELA: TIPO ENTIDADE =====
        // Armazena o tipo de entidade (partido ou tema) para cada configuração de tempo
        $db->exec("CREATE TABLE IF NOT EXISTS tipo_entidade (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            id_partido INTEGER NOT NULL,                  -- Partido (pode ser NULL para configuração global)
            tipo TEXT NOT NULL,                 -- Tipo de entidade: 'Municipio' ou 'partido' 
            FOREIGN KEY (id_partido) REFERENCES partidos(id)
            
        )");
        
        

        // Log de sucesso (opcional)
        error_log('[Database] Esquema SQLite inicializado com sucesso em ' . self::getPath());
    }
}
?>