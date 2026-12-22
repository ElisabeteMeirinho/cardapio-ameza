# AMEZA — cardápios digitais inclusivos

Plataforma independente do movimento Inclusão Alimentar.

## MVP planejado
- Catálogo público de estabelecimentos aprovados.
- Página pública individual por restaurante.
- Painel autenticado para cadastro, edição, rascunho e publicação de pratos.
- Declarações separadas: sem leite e derivados, sem lactose e sem glúten.
- Link público, QR Code e contato pelo WhatsApp.
- Painel administrativo para aprovação e suspensão de parceiros.

## Antes de ativar
Este repositório deve usar um **projeto Firebase exclusivo da AMEZA**. Não reutilize o Firebase institucional de Inclusão Alimentar. O arquivo `config.js` já aponta para o projeto Web exclusivo da AMEZA. A presença desses dados no código não confirma que as regras e demais recursos foram publicados no Console.

Consulte `INSTRUCOES-FIREBASE.md` e `CHECKLIST-PILOTO.md`.

## Testes de segurança do piloto

Use Node.js 24 (24.12+), Java 21 e execute na raiz:

```sh
npm install
npm run check:js
npm test
```

Os testes usam apenas o emulador do Firestore, identificado pelo projeto fictício `demo-ameza`. Não é necessário fornecer credenciais, acessar o Firebase real ou cadastrar empresas reais.

A aprovação e a suspensão atualizam a solicitação e o perfil público em um único lote. A regra de leitura de pratos públicos exige o prato publicado e a parceria aprovada com perfil ativo. Consultas públicas devem restringir `merchantUid` e `published == true`. Após suspender um estabelecimento, confirme também que os pratos foram despublicados antes de reaprová-lo.

A regra nova precisa ser validada no emulador antes de publicar no Console do projeto AMEZA; o GitHub Pages não publica regras do Firestore automaticamente.

## Estado
Código do piloto em preparação para homologação. Consulte o checklist e não use dados reais até concluir configurações, regras e testes funcionais.
