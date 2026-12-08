import type { DeclarativeRestApiSettings, IDataObject, IExecutePaginationFunctions, INodeExecutionData } from 'n8n-workflow';

// Return All and Limit (n8n review, 2026-12-08). With Return All on, the node follows the pages itself, 100 at a time,
// until one comes back short, so nobody has to copy an offset from one run to the next.
export const POR_PAGINA = 100;
const MAX_PAGINAS = 10000;

export async function paginarPorOffset(
	this: IExecutePaginationFunctions,
	requestOptions: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	const todos: INodeExecutionData[] = [];
	const corpo = (requestOptions.options.body ?? {}) as IDataObject;
	requestOptions.options.body = corpo;
	for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
		corpo.limit = POR_PAGINA;
		corpo.offset = pagina * POR_PAGINA;
		const itens = await this.makeRoutingRequest(requestOptions);
		todos.push(...itens);
		if (itens.length < POR_PAGINA) break;
	}
	return todos;
}

// Form responses page by date: each request asks for the ones answered before the oldest already received.
export async function paginarPorData(
	this: IExecutePaginationFunctions,
	requestOptions: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	const todos: INodeExecutionData[] = [];
	const corpo = (requestOptions.options.body ?? {}) as IDataObject;
	requestOptions.options.body = corpo;
	for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
		corpo.limit = POR_PAGINA;
		const itens = await this.makeRoutingRequest(requestOptions);
		todos.push(...itens);
		if (itens.length < POR_PAGINA) break;
		const ultimo = itens[itens.length - 1].json.respondido_em;
		if (typeof ultimo !== 'string') break;
		corpo.before = ultimo;
	}
	return todos;
}
