import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ZapzApi implements ICredentialType {
	name = 'zapzApi';

	displayName = 'ZAPZ API';

	icon = { light: 'file:../icons/zapz.svg', dark: 'file:../icons/zapz.svg' } as const;

	documentationUrl = 'https://github.com/nathanfvidal/n8n-nodes-zapz?tab=readme-ov-file#credencial';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Chave zap_live_ criada no ZAPZ em Configurações, aba API. Cada chave é de uma conexão (número).',
		},
		{
			displayName: 'Instance Name',
			name: 'instanceName',
			type: 'string',
			required: true,
			default: '',
			description: 'Nome da conexão da chave, como aparece no ZAPZ (o {instance} das rotas da API v2)',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				apikey: '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://usezapz.com/api/v2',
			url: '={{"/instance/connectionState/" + encodeURIComponent($credentials.instanceName)}}',
			method: 'GET',
		},
	};
}
