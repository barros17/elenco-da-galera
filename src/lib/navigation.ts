export function withoutDialog<T extends { dialogo?: unknown; id?: unknown }>(search: T) {
  const { dialogo: _dialogo, id: _id, ...rest } = search;
  return rest;
}

/** Abre um diálogo pela URL preservando a aba e os demais parâmetros atuais. */
export function withDialog<T extends object, D extends string>(search: T, dialogo: D, id?: string) {
  const base = withoutDialog(search as T & { dialogo?: unknown; id?: unknown });
  return { ...base, dialogo, ...(id ? { id } : {}) };
}
