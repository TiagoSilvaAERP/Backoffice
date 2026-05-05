==================================================
   README - ATUALIZAÇÕES DO WEBSITE (MAIO 2026)
==================================================

[ESTADO DO PROJETO]
O sistema evoluiu de um protótipo estático para uma 
aplicação dinâmica ligada a uma base de dados real.

[PRINCIPAIS ALTERAÇÕES]

1. BACKEND & ROTAS
   - O servidor (PHP) agora serve a pasta /public como raiz.
   - Configuração de rotas para permitir que o Frontoffice 
     comunique diretamente com as APIs do Backoffice.

2. AUTENTICAÇÃO
   - Implementado bloqueio de segurança: apenas utilizadores 
     logados podem aceder à gestão.
   - Restrição de funções: apenas utilizadores com perfil 
     "admin" podem criar ou apagar dados.

3. GESTÃO DE PARTIDOS (UPLOAD REAL)
   - Migração de LocalStorage para Base de Dados (persistência).
   - Atualização do 'apiRequest' no JS para suportar o envio 
     de ficheiros (FormData) em vez de apenas text.

4. INTERFACE DE ADMINISTRAÇÃO (admin.js)
   - Tabelas Dinâmicas: Listagem automática de utilizadores, 
     temas e tempos de fala sem necessidade de refresh.
   - Sincronização: Correção do erro visual (loop) que ocorria 
     quando uma imagem não era encontrada no servidor[cite: 1].

[NOTAS DE INSTALAÇÃO/TESTE]
- É necessário garantir permissões de escrita (chmod 777) na 
  pasta de imagens dentro do Docker para que o upload funcione.
==================================================