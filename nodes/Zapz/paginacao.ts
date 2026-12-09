import type { DeclarativeRestApiSettings, IDataObject, IExecutePaginationFunctions, INodeExecutionData } from 'n8n-workflow';

// Return All and Limit (n8n review, 2026-12-08). With Return All on, the node follows the pages itself, 100 at a time,
// until one comes back short, so nobody has to copy an offset from one run to the next.
export const POR_PAGINA = 100;
const MAX_PAGINAS = 10000;

// The page size has to match what the API gives at most per request: a route capped below 100 (pix/list gives 50) would
// otherwise look finished after its first full page. GET routes (business/getTemplates) take limit and offset in the
// query string; the others in the body.
export function paginarPorOffsetDe(porPagina: number) {
	return async function paginar(
		this: IExecutePaginationFunctions,
		requestOptions: DeclarativeRestApiSettings.ResultOptions,
	): Promise<INodeExecutionData[]> {
		const todos: INodeExecutionData[] = [];
		const naQuery = requestOptions.options.method === 'GET';
		const destino = ((naQuery ? requestOptions.options.qs : requestOptions.options.body) ?? {}) as IDataObject;
		if (naQuery) requestOptions.options.qs = destino;
		else requestOptions.options.body = destino;
		for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
			destino.limit = porPagina;
			destino.offset = pagina * porPagina;
			const itens = await this.makeRoutingRequest(requestOptions);
			todos.push(...itens);
			if (itens.length < porPagina) break;
		}
		return todos;
	};
}

export const paginarPorOffset = paginarPorOffsetDe(POR_PAGINA);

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
