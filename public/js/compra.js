(function () {
  const PLACEHOLDER = '/images/PLACEHOLDER.png';

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function urlSegura(u) {
    return typeof u === 'string' && /^https:\/\//i.test(u) ? u : '';
  }

  function limparSessao() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
  }

  function redirecionarSessaoExpirada() {
    limparSessao();
    window.location.replace('/login');
  }

  function obterTokenValido() {
    const t = localStorage.getItem('token');
    if (!t || t === 'null' || t === 'undefined' || !t.trim()) {
      redirecionarSessaoExpirada();
      return null;
    }
    return t.trim();
  }

  function criarHeaders() {
    const t = obterTokenValido();
    if (!t) return null;
    return { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' };
  }

  function formatarBRL(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  async function inicializarPagamento() {
    if (!obterTokenValido()) return;

    const $ = id => document.getElementById(id);
    const subtituloEl = $('compra-subtitulo');
    const listaEl = $('compra-lista-itens');
    const blocoTotalEl = $('compra-bloco-total');
    const totalEl = $('compra-total');
    const areaAdminEl = $('area-admin-solicitar');
    const btnAdminEl = $('btn-enviar-admin');
    const areaCheckoutEl = $('area-checkout');
    const confirmacaoEl = $('compra-confirmacao');
    const avisoMpEl = $('aviso-mp-status');

    if (!subtituloEl || !listaEl || !blocoTotalEl || !totalEl || !areaCheckoutEl || !confirmacaoEl) {
      console.error('Elementos do checkout ausentes no HTML.');
      return;
    }

    function obterDadosCliente() {
      const val = id => ($(id)?.value || '').trim();
      const nome = val('cliente-nome');
      const email = val('cliente-email');
      const cpfEl = $('cliente-cpf');
      const cpfLimpo = cpfEl ? cpfEl.value.replace(/\D/g, '') : '';
      const cep = val('cliente-cep');
      const cidade = val('cliente-cidade');
      const endereco = val('cliente-endereco');
      const numero = val('cliente-numero');

      if (!nome || !email || !cep || !cidade || !endereco || !numero) {
        alert('Preencha nome, e-mail e endereço completo para continuar.');
        return null;
      }
      if (cpfEl && cpfLimpo.length !== 11 && cpfLimpo.length !== 14) {
        alert('Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.');
        return null;
      }

      return {
        nome,
        email,
        identification: cpfLimpo ? { type: cpfLimpo.length === 14 ? 'CNPJ' : 'CPF', number: cpfLimpo } : undefined,
        endereco: `${endereco}, ${numero} - ${cidade} (CEP: ${cep})`
      };
    }

    function finalizarTela(titulo) {
      areaCheckoutEl.style.display = 'none';
      listaEl.innerHTML = '';
      blocoTotalEl.style.display = 'none';
      subtituloEl.textContent = titulo;
      if (typeof carregarCarrinho === 'function') carregarCarrinho();
    }

    async function enviarSolicitacaoAdmin(botaoEl, isContaCliente = false, valorTotalPedido = 0) {
      const headers = criarHeaders();
      if (!headers) return;

      let cliente = null;
      if (isContaCliente) {
        cliente = obterDadosCliente();
        if (!cliente) return;
      }

      if (botaoEl) botaoEl.disabled = true;
      try {
        const res = await fetch('/api/admin/solicitar-pedido', {
          method: 'POST',
          headers,
          body: cliente
            ? JSON.stringify({
                cliente_nome: cliente.nome,
                cliente_email: cliente.email,
                endereco_entrega: cliente.endereco,
                identification: cliente.identification
              })
            : undefined
        });

        if (res.status === 401) return redirecionarSessaoExpirada();

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.mensagem || 'Erro ao enviar pedido.');
          return;
        }

        if (isContaCliente) {
          finalizarTela('Pedido enviado com sucesso!');
          confirmacaoEl.innerHTML = `
            <div class="comprovante-box">
              <h2>Pedido Registrado — #${esc(data.pedido_id || 'Teste')}</h2>
              <p><strong>Cliente:</strong> ${esc(cliente.nome)} (${esc(cliente.email)})</p>
              <p><strong>Endereço:</strong> ${esc(cliente.endereco)}</p>
              <p><strong>Status:</strong> Enviado ao painel administrativo (Modo Teste)</p>
              <p><strong>Valor Total:</strong> ${formatarBRL(data.valor_total || valorTotalPedido)}</p>
              <a href="/produtos" class="compra-btn-link">Voltar ao Catálogo</a>
            </div>
          `;
        } else {
          if (typeof carregarCarrinho === 'function') carregarCarrinho();
          window.location.href = '/admin';
        }
      } catch (e) {
        console.error(e);
        alert('Falha de conexão. Tente novamente.');
      } finally {
        if (botaoEl) botaoEl.disabled = false;
      }
    }

    async function enviarPagamento(payloadExtra) {
      const headers = criarHeaders();
      if (!headers) return;

      const cliente = obterDadosCliente();
      if (!cliente) throw new Error('Dados do cliente inválidos');

      const payer = payloadExtra.payer || {};
      const identification = payer.identification || cliente.identification;

      const res = await fetch('/api/pagamento/processar', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...payloadExtra,
          cliente_nome: cliente.nome,
          endereco_entrega: cliente.endereco,
          payer: {
            ...payer,
            email: payer.email || cliente.email,
            ...(identification ? { identification } : {})
          }
        })
      });

      if (res.status === 401) return redirecionarSessaoExpirada();

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.mensagem || 'Não foi possível concluir o pagamento.');
        throw new Error(data.mensagem || 'Erro no pagamento');
      }

      finalizarTela('Pedido registrado com sucesso!');

      let detalhe = '';
      if (data.qr_code_base64) {
        detalhe = `
          <div class="pix-area">
            <h3>Pagamento via Pix</h3>
            <img src="data:image/png;base64,${esc(data.qr_code_base64)}" alt="QR Code Pix">
            <div class="pix-copia">${esc(data.qr_code)}</div>
          </div>
        `;
      } else if (urlSegura(data.ticket_url)) {
        detalhe = `<p><a href="${esc(data.ticket_url)}" target="_blank" rel="noopener noreferrer" class="compra-btn-link">Ver Boleto / Comprovante</a></p>`;
      }

      confirmacaoEl.innerHTML = `
        <div class="comprovante-box">
          <h2>Compra Finalizada — Pedido #${esc(data.pedido_id)}</h2>
          <p><strong>Cliente:</strong> ${esc(cliente.nome)} (${esc(cliente.email)})</p>
          <p><strong>Endereço:</strong> ${esc(cliente.endereco)}</p>
          <p><strong>Status do pagamento:</strong> ${esc(data.status)}</p>
          <p><strong>Método:</strong> ${esc(data.metodo_pagamento || '-')}</p>
          <p><strong>ID Mercado Pago:</strong> ${esc(data.mp_payment_id)}</p>
          <p><strong>Valor Total:</strong> ${formatarBRL(data.valor_total)}</p>
          ${detalhe}
          <a href="/produtos" class="compra-btn-link">Voltar ao Catálogo</a>
        </div>
      `;
    }

    try {
      let usuarioSalvo = null;
      try { usuarioSalvo = JSON.parse(localStorage.getItem('usuario') || 'null'); } catch (_) {}
      const isAdmin = Boolean(usuarioSalvo && usuarioSalvo.perfil === 'admin');

      const headers = criarHeaders();
      if (!headers) return;

      const resp = await fetch('/api/carrinho', { headers });
      if (resp.status === 401) return redirecionarSessaoExpirada();

      const itens = await resp.json().catch(() => []);
      if (!Array.isArray(itens) || itens.length === 0) {
        subtituloEl.textContent = 'Seu carrinho está vazio.';
        listaEl.innerHTML = `
          <div class="compra-vazio">
            <p>Adicione produtos antes de avançar para o pagamento.</p>
            <a href="/produtos" class="compra-btn-link">Ir para Produtos</a>
          </div>
        `;
        return;
      }

      const valorTotal = Number(
        itens.reduce((acc, i) => acc + Number(i.preco || 0) * Number(i.quantidade || 1), 0).toFixed(2)
      );

      listaEl.innerHTML = itens
        .map(item => {
          const qtd = Number(item.quantidade || 1);
          return `
            <li class="compra-item">
              <div class="compra-item-esq">
                <img src="${esc(item.imagem || PLACEHOLDER)}" alt="${esc(item.nome)}">
                <div>
                  <div class="compra-item-nome">${esc(item.nome)}</div>
                  <div class="compra-item-qtd">Unitário: ${formatarBRL(item.preco)} • Qtd: ${qtd}</div>
                </div>
              </div>
              <div class="compra-item-preco">${formatarBRL(Number(item.preco || 0) * qtd)}</div>
            </li>
          `;
        })
        .join('');

      listaEl.querySelectorAll('img').forEach(img =>
        img.addEventListener('error', () => { img.src = PLACEHOLDER; }, { once: true })
      );

      totalEl.textContent = formatarBRL(valorTotal);
      blocoTotalEl.style.display = 'flex';

      if (isAdmin) {
        subtituloEl.textContent = 'Confira os itens abaixo e envie a solicitação para a página de admin:';
        areaCheckoutEl.style.display = 'none';
        if (areaAdminEl) areaAdminEl.style.display = 'block';
        if (btnAdminEl) btnAdminEl.addEventListener('click', () => enviarSolicitacaoAdmin(btnAdminEl, false));
        return;
      }

      if (usuarioSalvo?.nome && $('cliente-nome')) $('cliente-nome').value = usuarioSalvo.nome;
      if (usuarioSalvo?.email && $('cliente-email')) $('cliente-email').value = usuarioSalvo.email;

      subtituloEl.textContent = 'Confira os itens abaixo e escolha a forma de pagamento:';
      areaCheckoutEl.style.display = 'block';

      const btnPag = $('btn-confirmar-pagamento');
      if (btnPag) {
        btnPag.addEventListener('click', async () => {
          const metodo = $('metodo-pagamento-select')?.value;
          btnPag.disabled = true;
          try {
            await enviarPagamento({ payment_method_id: metodo });
          } catch (_) {
            // erro já exibido
          } finally {
            btnPag.disabled = false;
          }
        });
      }

      const btnOrc = $('btn-solicitar-orcamento-cliente');
      if (btnOrc) {
        btnOrc.addEventListener('click', () => enviarSolicitacaoAdmin(btnOrc, true, valorTotal));
      }

      const PUBLIC_KEY = 'SUA_PUBLIC_KEY_AQUI';
      if (typeof MercadoPago !== 'undefined' && PUBLIC_KEY && !PUBLIC_KEY.startsWith('SUA_')) {
        const mp = new MercadoPago(PUBLIC_KEY, { locale: 'pt-BR' });
        await mp.bricks().create('payment', 'paymentBrick_container', {
          initialization: { amount: valorTotal },
          customization: {
            visual: { style: { theme: 'dark' } },
            paymentMethods: {
              creditCard: 'all',
              debitCard: 'all',
              ticket: 'all',
              bankTransfer: 'all',
              maxInstallments: 12
            }
          },
          callbacks: {
            onReady: () => {
              const box = $('pagamento-padrao-box');
              if (box) box.style.display = 'none';
            },
            onSubmit: ({ formData }) => enviarPagamento(formData),
            onError: err => {
              console.error('Erro no Payment Brick:', err);
              if (avisoMpEl) avisoMpEl.textContent = 'Checkout externo indisponível no momento; use a opção acima.';
            }
          }
        });
      } else if (avisoMpEl) {
        avisoMpEl.textContent = 'Configure sua Public Key do Mercado Pago no compra.js para ativar o Brick completo.';
      }
    } catch (erro) {
      console.error('Erro ao carregar checkout:', erro);
      subtituloEl.textContent = 'Erro ao carregar os dados de compra.';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarPagamento);
  } else {
    inicializarPagamento();
  }
})();