import type { INodePropertyOptions } from 'n8n-workflow';

/** Os eventos do webhook de saída do ZAPZ (EVENT_UI_MAP do servidor), com o nome que a tela Webhooks mostra. */
export const EVENTOS: INodePropertyOptions[] = [
	{ name: 'Atualização Da Conta', value: 'account_update', description: 'Mudanças na conta do WhatsApp Business' },
	{ name: 'Macro Executada', value: 'macro_executada', description: 'Quando alguém da equipe roda uma macro com a ação de evento de webhook' },
	{ name: 'Mensagem Recebida', value: 'message_received', description: 'Quando uma mensagem de texto, mídia ou reação chega' },
	{ name: 'Nova Conversa', value: 'conversation_created', description: 'Quando uma nova conversa é iniciada' },
	{ name: 'Qualidade Do Número', value: 'phone_number_quality', description: 'Mudanças na qualidade do número de telefone' },
	{ name: 'Status Da Mensagem', value: 'message_status', description: 'Quando o status muda (enviado, entregue, lido, falhou)' },
	{ name: 'Status Do Template', value: 'message_template_status', description: 'Quando um template é aprovado, rejeitado ou atualizado' },
	{ name: 'Transbordo Do Agente De IA', value: 'bot_handoff', description: 'Quando o Agente de IA passa a conversa para a equipe' },
];
