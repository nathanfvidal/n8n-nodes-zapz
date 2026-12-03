# ZAPZ para n8n

Nodes do [ZAPZ](https://usezapz.com) para o n8n. O ZAPZ é uma plataforma de atendimento no WhatsApp pela API
oficial da Meta. Com estes nodes, um workflow do n8n recebe as mensagens e os eventos de um número conectado ao ZAPZ
e responde por ele.

- **ZAPZ Trigger**: dispara o workflow quando chega mensagem ou acontece um evento na conexão.
- **ZAPZ**: envia texto, mídia, template e botões, liga ou desliga o agente de IA na conversa, marca como lida,
  normaliza número, envia formulário e cuida das etiquetas.

## Instalação

No n8n, abra **Settings > Community Nodes > Install** e digite `@usezapz/n8n-nodes-zapz`.
Guia oficial: [Install community nodes](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credencial

1. No ZAPZ, abra **Configurações**, aba **API**, e crie uma chave para a conexão (o número) que o n8n vai usar.
   A chave começa com `zap_live_` e é de uma conexão só.
2. No n8n, crie a credencial **ZAPZ API** com a chave e o nome da conexão (o mesmo que aparece no ZAPZ).
3. Clique em **Test**: o n8n confere a chave no status da conexão.

## ZAPZ Trigger

Escolha os eventos e ative o workflow. Ao ativar, o node cadastra sozinho um webhook de saída na conexão, com o nome
`n8n: <nome do workflow>`; ao desativar, apaga. Na tela **Webhooks** do ZAPZ ele aparece com o selo
"Criado pela API".

| Evento | Quando |
| --- | --- |
| Mensagem Recebida | Chega uma mensagem de texto, mídia ou reação |
| Status Da Mensagem | O status muda (enviado, entregue, lido, falhou) |
| Status Do Template | Um template é aprovado, rejeitado ou atualizado |
| Atualização Da Conta | Muda algo na conta do WhatsApp Business |
| Qualidade Do Número | Muda a qualidade do número |
| Transbordo Do Agente De IA | O agente de IA passa a conversa para a equipe |
| Nova Conversa | Uma conversa nova começa |
| Macro Executada | Alguém da equipe roda uma macro com a ação de evento de webhook |

Sem nenhum evento marcado, o workflow recebe todos, menos Macro Executada.

Cada aviso chega assinado (`X-Zapz-Signature`, HMAC SHA-256 de `Webhook-Id.Webhook-Timestamp.corpo`). O node
confere a assinatura e a hora (até 5 minutos de diferença) e responde 401 a qualquer aviso que não veio do ZAPZ, sem
disparar o workflow.

## ZAPZ (ações)

| Recurso | Operação | Rota da API v2 |
| --- | --- | --- |
| Mensagem | Enviar Texto | `message/sendText` |
| Mensagem | Enviar Mídia | `message/sendMedia` |
| Mensagem | Enviar Template | `message/sendTemplate` |
| Mensagem | Enviar Botões | `message/sendButtons` |
| Conversa | Ligar Ou Desligar O Agente | `chat/toggleBot` |
| Conversa | Marcar Como Lida | `chat/markMessageAsRead` |
| Contato | Normalizar Número | `chat/checkIsWhatsApp` |
| Formulário | Enviar | `forms/send` |
| Etiqueta | Atualizar | `label/updateLabels` |
| Etiqueta | Listar | `label/getLabels` |

A referência completa da API está em [usezapz.com/docs](https://usezapz.com/docs). O node também pode ser usado
como ferramenta de um agente de IA do n8n.

## Compatibilidade

Testado no n8n 3.4.3 (03/12/2026), com mensagem real de WhatsApp indo e voltando pelo gatilho e pelo Enviar Texto. Funciona na conexão pela API oficial da Meta.

## Licença

[MIT](LICENSE)
