# Checklist do piloto AMEZA

## Configuração
- [ ] Projeto Firebase exclusivo da AMEZA criado.
- [ ] `config.js` preenchido com os dados do app Web correto.
- [ ] Authentication e-mail/senha ativado.
- [ ] Domínio de hospedagem autorizado no Firebase.
- [x] Regras de isolamento e suspensão publicadas no projeto correto em 22/12/2026 (versão anterior à inclusão do aceite).
- [ ] Após revisão documental, publicar as regras de aceite e verificar fluxo.
- [ ] Conta administradora cadastrada manualmente em `platformAdmins`.

## Testes de regressão em ambiente local
- [x] Executar `npm run check:js` — scripts verificados em 22/12/2026.
- [x] Executar `npm test` no emulador, sem credenciais reais — 9 testes aprovados em 22/12/2026.
- [x] Confirmar no emulador que usuários não podem ler os rascunhos de outro restaurante nem alterar suas informações.
- [x] Confirmar no emulador que a suspensão bloqueia a leitura direta de pratos mesmo se a limpeza dos campos `published` ainda não terminou.
- [ ] Verificar se todo perfil ativo tem uma parceria aprovada antes de publicar as novas regras.

## Testes com dados fictícios
- [ ] Criar conta de estabelecimento e confirmar e-mail.
- [ ] Enviar solicitação de parceria.
- [ ] Administrador aprova e ativa perfil público.
- [ ] Restaurante entra no painel.
- [ ] Cadastrar, editar, ocultar, publicar e excluir um prato.
- [ ] Prato aparece somente quando publicado.
- [ ] Restaurante aparece no catálogo enquanto ativo.
- [ ] Página pública individual abre pelo link.
- [ ] QR Code direciona ao cardápio individual.
- [ ] WhatsApp abre com o contato comercial correto.
- [ ] Filtros distinguem sem leite, sem lactose e sem glúten.
- [ ] Suspensão retira o restaurante e os pratos do catálogo.

## Antes do piloto real
- [ ] Política de privacidade, termos e retenção aprovados; consultar OPERACAO-PILOTO-LEGAL.md.
- [ ] Aceite obrigatório e versão/data registrados no teste fictício.
- [ ] Contatos publicados conferidos com os restaurantes.
- [ ] Declarações de ingredientes, alergênicos e contato cruzado revisadas.
- [ ] Nenhuma informação é apresentada como certificação sanitária.
- [ ] Piloto gratuito por 30 dias, sem cobrança ou conversão automática. Oferta paga somente após regularização e novo aceite.
