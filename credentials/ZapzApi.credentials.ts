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

	documentationUrl = 'https://github.com/nathanfvidal/n8n-nodes-zapz?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'zap_live_ key created in ZAPZ under Settings, API tab. Each key belongs to one connection (phone number).',
		},
		{
			displayName: 'Instance Name',
			name: 'instanceName',
			type: 'string',
			required: true,
			default: '',
			description: 'Name of the key connection as shown in ZAPZ (the {instance} in API v2 routes)',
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
