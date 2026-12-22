# Recuperação de senha Avalon

## Comportamento

- Entrada: **Esqueci minha senha**, `/recuperar-senha`.
- Solicitação e reenvio por e-mail com resposta genérica, sem revelar cadastros existentes.
- Link válido por 15 minutos, de uso único. Senha antiga nunca é enviada.
- `/redefinir-senha#token=...` recebe o segredo no fragmento; a página o remove do endereço e o mantém apenas em memória para o POST. Sem armazenamento local e com política no-referrer.
- Senhas com 12 a 128 caracteres e confirmação no formulário. A biblioteca Better Auth já instalada faz geração, validação, expiração, consumo do link e proteção da senha. Não foi implementado algoritmo de autenticação próprio.
- Redefinição revoga as sessões anteriores e preserva ID, torneios, vínculos e créditos.
- Origem exata, campos permitidos e limites de tentativas no servidor. O botão de reenvio aguarda 60 segundos.
- Sem credenciais de envio, a tela informa que o serviço não está ativado e não promete enviar mensagens.

## Ativação do envio

A integração preparada usa a API transacional da Brevo via HTTPS, sem dependência de SMTP local. Não cria contas nem contrata planos automaticamente.

1. Criar ou entrar em uma conta Brevo e concluir a verificação solicitada pelo provedor.
2. Em **Configurações > Remetentes, domínios e IPs > Remetentes**, adicionar o nome Avalon e um e-mail controlado pelo responsável. Confirmar o código recebido nesse endereço. A Brevo recomenda domínio autenticado; quando não existe, conferir as condições e limitações atuais de envio no painel.
3. Criar uma chave de API para os envios. Não usar chave SMTP nem publicar a chave em código/chat.
4. Cadastrar as variáveis de produção via configuração segura do Sites:
   - `AVALON_BREVO_API_KEY`: segredo, chave da API Brevo.
   - `AVALON_MAIL_FROM`: endereço do remetente verificado.
   - `AVALON_AUTH_URL`: manter a origem HTTPS já configurada do Avalon.
5. Publicar novamente para aplicar o ambiente. GET `/api/avalon-auth/recovery-config` deve retornar `enabled:true`.
6. Com autorização do titular, solicitar recuperação em uma conta de teste controlada, conferir entrega/spam e concluir a nova senha pessoalmente. Não enviar mensagens reais em testes automatizados.

No Cloudflare, o envio usa `waitUntil` para completar a tarefa após a resposta, evitando esperar a rede do provedor no pedido público. Falhas do envio são registradas com mensagem genérica, sem destinatário, link ou chave; acompanhar o painel transacional do provedor e os erros do Worker. Não há retentativa automática; o usuário pode reenviar após aguardar.

Testes: `node --test tests/password-recovery.test.mjs`. SQLite em memória, contas fictícias e envio simulado. Cobrem fluxo completo, isolamento do segredo, expiração, reutilização recusada, sessão revogada, preservação da identidade, rate limit e indisponibilidade sem credenciais.

Referências oficiais: [Better Auth](https://better-auth.com/docs/authentication/email-password), [API Brevo](https://developers.brevo.com/reference/send-transac-email), [validar remetente](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email), [Cloudflare waitUntil](https://developers.cloudflare.com/changelog/post/2025-08-08-add-waituntil-cloudflare-workers/).
