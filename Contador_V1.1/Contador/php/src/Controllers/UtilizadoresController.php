<?php
namespace Controllers;

use Database\Connection;

class UtilizadoresController
{
    public function getAll()
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query('SELECT id, username, password, role FROM utilizadores ORDER BY id ASC');
        echo json_encode($stmt->fetchAll(\PDO::FETCH_ASSOC));
    }

    public function get($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'SELECT id, username, password, role FROM utilizadores WHERE id = :id LIMIT 1',
            ['id' => $id]
        );

        $item = $stmt->fetch(\PDO::FETCH_ASSOC);

        if (!$item) {
            http_response_code(404);
            echo json_encode(['error' => 'Utilizador não encontrado']);
            return;
        }

        echo json_encode($item);
    }

    public function create($payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        if (empty($payload['username']) || empty($payload['password']) || empty($payload['role'])) {
            http_response_code(400);
            echo json_encode(['error' => 'username, password e role são obrigatórios']);
            return;
        }

        $stmt = Connection::query(
            'INSERT INTO utilizadores (username, password, role) VALUES (:username, :password, :role)',
            [
                'username' => $payload['username'],
                'password' => $payload['password'],
                'role' => $payload['role'],
            ]
        );

        http_response_code(201);
        echo json_encode(['success' => true, 'id' => Connection::getInstance()->lastInsertId()]);
    }

    public function update($id, $payload)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query(
            'UPDATE utilizadores
             SET username = :username, password = :password, role = :role
             WHERE id = :id',
            [
                'id' => $id,
                'username' => $payload['username'] ?? '',
                'password' => $payload['password'] ?? '',
                'role' => $payload['role'] ?? 'admin',
            ]
        );

        echo json_encode(['success' => true, 'updated' => $stmt->rowCount()]);
    }

    public function delete($id)
    {
        header('Content-Type: application/json; charset=utf-8');

        $stmt = Connection::query('DELETE FROM utilizadores WHERE id = :id', ['id' => $id]);
        echo json_encode(['success' => true, 'deleted' => $stmt->rowCount()]);
    }
}