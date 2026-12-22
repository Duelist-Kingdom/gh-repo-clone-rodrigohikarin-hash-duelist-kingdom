# Imagens e pré-check-in no calendário

No calendário, entre com sua conta, escolha a loja administrada ou **Organizador independente**, preencha o anúncio e salve. Organizadores informam o nome público da organização; não recebem loja, carteira, créditos ou pontos de fidelidade.

Depois de salvar, use **Imagem de chamada** para enviar JPEG/PNG de até 4 MB e 24 megapixels. **Editar anúncio** abre os controles de imagem e **Ver pré-check-ins**. A imagem pode ser ampliada nos cartões do calendário completo e na agenda da área do jogador. Imagens de rascunhos e lojas privadas exigem a sessão de seu responsável.

Jogadores autenticados podem fazer e cancelar seu próprio **pré-check-in**. O botão aceita novos registros até o início do evento (horário de Brasília), quando publicado e habilitado. Isso registra intenção de participar; não reserva vaga, confirma presença física, importa jogadores para torneios ou movimenta créditos. A confirmação presencial por código/QR e as inscrições existentes permanecem separadas.

## API

Todas as escritas exigem sessão Avalon e origem do próprio site. A identidade vem da sessão; `user`/`name` enviados pelo cliente não identificam o participante.

| Rota                                                        | Uso                                                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/calendar?month=AAAA-MM`                           | Agenda pública; com sessão inclui `myCheckin`, `authenticated` e os anúncios geridos pela conta.                                                        |
| `POST /api/calendar`                                        | Anúncio existente de loja ou `store: "@organizer"`, `organizerName`, `checkinEnabled` booleano e campos atuais. `revision` protege contra concorrência. |
| `GET /api/calendar/media?store=...&event=...`               | Imagem, validando visibilidade atual do anúncio e da loja; sem cache público.                                                                           |
| `PUT /api/calendar/media?store=...&event=...&revision=N`    | Corpo binário JPEG/PNG; proprietário/equipe da loja ou dono do anúncio independente. Retorna nova revisão.                                              |
| `DELETE /api/calendar/media?store=...&event=...&revision=N` | Remove imagem e incrementa revisão.                                                                                                                     |
| `POST /api/calendar/checkin`                                | JSON `{store,event,action:"checkin"}` ou `"cancel"`. Repetição não duplica registro.                                                                    |
| `GET /api/calendar/checkins?store=...&event=...`            | Lista somente para responsáveis. Retorna nome/data e total, sem e-mail ou credenciais.                                                                  |

Migração `0005_clean_wasp.sql`: acrescenta `calendar_organizer_events` e `calendar_checkins`; não altera registros existentes. Os anúncios de lojas continuam em `store_records`. Imagens usam o binding R2 `BUCKET` existente, com chaves aleatórias e gravação condicionada à revisão no banco.

Validação: suíte completa de 57 testes, incluindo duas organizações, sessões distintas, tentativa de falsificar jogador, origem externa, duplicidade, cancelamento, prazo encerrado, upload inválido/grande, imagem de rascunho, loja privada e ausência de movimentação financeira. Prévia local testa a interface usando sessões e banco isolados e armazenamento de imagens em memória; nenhum evento fictício é publicado em produção.
