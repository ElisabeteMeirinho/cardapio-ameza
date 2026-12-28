# AMEZA — homologação de cadastro, pedidos e indicadores

Ambiente isolado. NÃO publicar esta branch em produção nem usar dados pessoais reais.

## Entradas independentes
- index.html: catálogo público e links para cliente/parceria. Sem link administrativo.
- cliente.html: cadastro obrigatório com Google ou e-mail verificado, nome, WhatsApp e ciência de teste; pedidos e histórico do próprio consumidor. cliente.html?loja=UID abre pedidos para um restaurante específico; menu.html?loja=UID oferece o link.
- restaurante.html: painel de estabelecimento aprovado, cardápio, pedidos atribuídos ao próprio UID, atualização de etapas e link manual de WhatsApp após consentimento.
- gestao.html: acesso separado (não anunciado no site). Gestão de parcerias e resumo agregado (sem acesso a pedidos privados).
- config.js contém apenas valores fictícios/pendentes de homologação; nunca utilizar a configuração de produção.

## Testes locais (sem cobrança)
Node, Java e npm ci; rodar npm test, que inicia emuladores Auth e Firestore no projeto demo-ameza. Para trabalhar nas telas, executar:
1. firebase emulators:start --only auth,firestore --project demo-ameza (ou npx firebase ...)
2. Servir a pasta completa do repositório por HTTP local, preferencialmente sob /cardapio-ameza/ para manter as imagens existentes.
3. Criar contas fictícias e confirmar e-mails no Auth emulado. Aprovar restaurante com conta administrativa cujo UID foi autorizado no emulador.
4. Para gerar o painel com dados reais do emulador: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run metrics:hml. O botão de atualização consulta o último resumo, não dispara uma leitura privilegiada.
O navegador utiliza os módulos Firebase CDN já adotados pelo projeto. O emulador local precisa estar funcionando; a hospedagem remota precisa de um projeto Firebase de homologação separado e configurado.

## Segurança
- Cadastro de consumidor obrigatório, e-mail verificado, nome, telefone e aceite de ciência de teste. Sem pedido de visitante anônimo. WhatsApp tem somente verificação de formato, não de titularidade.
- Perfis e endereços salvos privados. Pedidos protegidos por UID do cliente e restaurante aprovado e ativo. O consumidor vê o próprio histórico em todos os restaurantes.
- Repetir pedido carrega o catálogo atual e exige revisar e enviar; produtos indisponíveis não entram. Preços e subtotal conferidos no banco.
- Frete e total final confirmados pelo restaurante; sem pagamento real. Status acompanhável no site; WhatsApp manual, sem API paga.
- platformMetrics/overview: somente admin autorizado pode ler; nenhum navegador pode escrever. A agregação confiável de homologação lê dados do emulador e grava apenas totais, sem dados pessoais ou identificadores individuais. Total de clientes = perfis concluídos; vendas = pedidos concluídos, não pagamentos comprovados nem receita da AMEZA.

## Pendências antes do piloto real
- Publicar ambiente Firebase/hosting de homologação separado e validar visualmente nos dispositivos. Não foi realizado deploy de regras, domínio ou alteração na main.
- Habilitar e validar Google OAuth no projeto HML; configurar MFA administrativa antes da produção, termos e política oficiais, retenção e exclusão de cadastro. A caixa de ciência é somente de teste.
- Trocar o job de métricas local por processo confiável de produção com credencial de servidor e atualização programada; filtros por período, cidade/restaurante e indicadores de mensalidade, receita/inadimplência e custo ainda precisam de dados e processos próprios. Nunca usar credencial privilegiada no frontend. Sem dados financeiros inventados.
- Refatorar limite de 3 linhas de produtos por pedido (até 10 unidades por linha), decorrente do limite de expressões das regras. Integrar cálculo de frete confiável e proteções contra abuso. Revisar personalização do cardápio real.
