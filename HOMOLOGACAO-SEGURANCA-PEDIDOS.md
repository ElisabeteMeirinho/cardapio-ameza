# AMEZA — homologação da segurança de pedidos

Data: 26/12/2026 (Brasil). Esta branch não deve ser publicada em produção sem integração, revisão e teste de ponta a ponta.

## Escopo
- Regras Firestore para orders, customerProfiles e addresses. Identidade do token Auth, não do navegador.
- Consumidor apenas lê seus próprios pedidos, inclusive visitante com Auth anônima. Restaurante aprovado e ativo apenas lê e opera pedidos do próprio estabelecimento.
- Endereços salvos são privados do titular. O restaurante recebe apenas o endereço e contato informados no pedido destinado a ele; administração sem acesso automático a esses dados.
- Preços são conferidos no catálogo publicado; subtotal validado no banco. Restaurante confirma frete e total. Sem confirmação de pagamento.
- Somente transições previstas; pedido, vínculo, itens e endereço não podem ser alterados arbitrariamente. Exclusão direta bloqueada.
- Adaptadores secure-auth.js e secure-orders.js para a futura interface. Google / e-mail com verificação / visitante anônimo; sem SMS. Acompanhamento em tempo real pela consulta autorizada. Login Google pode vincular uma conta anônima quando ainda não existe outra conta; fusão de contas não implementada.

## Validação
Executar npm ci e npm test (Java e Firebase Emulator necessários). Projeto fictício demo-ameza, sem utilizar os dados ou contas reais. Resultado local: 23 testes passaram, 0 falharam (9 preexistentes e 14 novos). Inclui integração do módulo de pedidos via sessões simuladas autenticadas no emulador.

## Limites e pendências obrigatórias antes do piloto real
- Atualmente somente 3 linhas de itens por pedido (até 10 unidades por linha): validação de 4 linhas excedeu o limite de expressões do Firestore no emulador. Refatorar para validar carrinhos maiores de forma segura.
- Integrar a interface pública, checkout, login, histórico e painel do restaurante; impedir exposição de pedidos e etapas via demo local em produção; validar logout/troca de usuário em dispositivos compartilhados; não usar cache persistente de dados pessoais sem análise.
- Implementar a regra final do frete confiável (distância/bairro), sem confiar no navegador, e controle de abuso/spam. Avaliar arquitetura e custos antes de habilitar serviços pagos.
- Validar login Google real e origem autorizada, fluxo de verificação e continuidade do visitante. SMS não habilitado.
- Validar em ambiente Firebase de homologação separado, criar duas contas de restaurante e duas de consumidor de teste, testar com dispositivos independentes e garantir administração restrita.
- Definir retenção, remoção controlada, auditoria e processo de suporte; não expor dados individuais ao administrador automaticamente.
- Não houve alteração em main, implantação de regras Firebase ou cobrança.
