import type {
	IDataObject,
	IHookFunctions,
	IHttpRequestMethods,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';
import { assinaturaValida } from './assinatura';
import { EVENTOS } from './eventos';

const BASE = 'https://usezapz.com/api/v2';

type DadosDoGatilho = { webhookId?: string; segredo?: string };

async function chamarApi(
	ctx: IHookFunctions,
	metodo: IHttpRequestMethods,
	rota: string,
	corpo: IDataObject = {},
): Promise<IDataObject> {
	const credenciais = await ctx.getCredentials('zapzApi');
	const instancia = encodeURIComponent(String(credenciais.instanceName ?? ''));
	try {
		return (await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'zapzApi', {
			method: metodo,
			url: `${BASE}/${rota}/${instancia}`,
			body: corpo,
			json: true,
		})) as IDataObject;
	} catch (erro) {
		throw new NodeApiError(ctx.getNode(), erro as never);
	}
}

export class ZapzTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ZAPZ Trigger',
		name: 'zapzTrigger',
		icon: { light: 'file:../../icons/zapz.svg', dark: 'file:../../icons/zapz.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].length ? $parameter["events"].join(", ") : "All events"}}',
		description: 'Starts the workflow when a message arrives or an event happens on a ZAPZ connection',
		defaults: { name: 'ZAPZ Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'zapzApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				options: EVENTOS,
				default: ['message_received'],
				description:
					'Events that start the workflow. With none selected, it receives all of them except Macro Run.',
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const dados = this.getWorkflowStaticData('node') as DadosDoGatilho;
				if (!dados.webhookId || !dados.segredo) return false;
				const resposta = await chamarApi(this, 'POST', 'webhook/list');
				const lista = (resposta.webhooks as IDataObject[] | undefined) ?? [];
				const url = this.getNodeWebhookUrl('default');
				if (lista.some((w) => w.id === dados.webhookId && w.url === url)) return true;
				delete dados.webhookId;
				delete dados.segredo;
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const dados = this.getWorkflowStaticData('node') as DadosDoGatilho;
				const nome = this.getWorkflow().name ?? 'workflow';
				const resposta = await chamarApi(this, 'POST', 'webhook/create', {
					url: this.getNodeWebhookUrl('default'),
					events: this.getNodeParameter('events', []) as string[],
					label: `n8n: ${nome}`.slice(0, 80),
				});
				if (typeof resposta.id !== 'string' || typeof resposta.secret !== 'string') return false;
				dados.webhookId = resposta.id;
				dados.segredo = resposta.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const dados = this.getWorkflowStaticData('node') as DadosDoGatilho;
				if (dados.webhookId) {
					try {
						await chamarApi(this, 'POST', 'webhook/delete', { id: dados.webhookId });
					} catch (erro) {
						this.logger.warn(`ZAPZ: could not delete webhook ${dados.webhookId}: ${String(erro)}`);
						return false;
					}
				}
				delete dados.webhookId;
				delete dados.segredo;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const dados = this.getWorkflowStaticData('node') as DadosDoGatilho;
		const req = this.getRequestObject() as unknown as { rawBody?: Buffer | string };
		const cabecalhos = this.getHeaderData() as Record<string, string | undefined>;
		const corpo = req.rawBody === undefined ? '' : req.rawBody.toString();
		const valido = assinaturaValida(
			dados.segredo ?? '',
			cabecalhos['webhook-id'] ?? '',
			cabecalhos['webhook-timestamp'] ?? '',
			corpo,
			cabecalhos['x-zapz-signature'] ?? '',
			Math.floor(Date.now() / 1000),
		);
		if (!valido) {
			const res = this.getResponseObject();
			res.status(401).json({ error: 'Invalid signature' });
			return { noWebhookResponse: true };
		}
		return { workflowData: [this.helpers.returnJsonArray(this.getBodyData())] };
	}
}
