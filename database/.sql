CREATE DATABASE IF NOT EXISTS BDHDS CHARACTER SET utf8mb4;
USE BDHDS;

CREATE TABLE IF NOT EXISTS usuarios (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  nome       VARCHAR(100) NOT NULL,
  login      VARCHAR(50)  NOT NULL UNIQUE,
  senha      VARCHAR(255) NOT NULL,
  perfil     VARCHAR(20)  NOT NULL DEFAULT 'user',
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

-- Para transformar um usuário já cadastrado em admin:
-- UPDATE usuarios SET perfil = 'admin' WHERE login = 'seulogin';

CREATE DATABASE IF NOT EXISTS BDHDS CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE BDHDS;


-- Usuários (a senha é guardada como hash do bcrypt, por isso 255 caracteres)
CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(150) NOT NULL,
  login VARCHAR(100) NOT NULL UNIQUE,
  senha VARCHAR(255) NOT NULL,
  perfil VARCHAR(20) NOT NULL DEFAULT 'cliente'
);

-- Carrinho salvo na conta de cada usuário
CREATE TABLE IF NOT EXISTS carrinho (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_login VARCHAR(100) NOT NULL,
  produto_id VARCHAR(100) NOT NULL,
  nome VARCHAR(255) NOT NULL,
  preco DECIMAL(10, 2) NOT NULL,
  imagem VARCHAR(255),
  quantidade INT NOT NULL DEFAULT 1,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_usuario_produto (usuario_login, produto_id)
);

-- Pedidos (pagamentos do Mercado Pago e solicitações de admin)
CREATE TABLE IF NOT EXISTS pedidos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_login VARCHAR(100) NOT NULL,
  mp_payment_id VARCHAR(100),
  status_pagamento VARCHAR(50) NOT NULL,
  metodo_pagamento VARCHAR(50),
  valor_total DECIMAL(10, 2) NOT NULL,
  itens_json LONGTEXT NOT NULL,
  cliente_nome VARCHAR(150) NULL,
  endereco_entrega VARCHAR(300) NULL,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);