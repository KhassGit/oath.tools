export function gameSearchRequest(query, catalogStale) {
  if (!catalogStale) return { ...query, submit: query.unsupported.length === 0 };
  return {
    name: query.name,
    mods: '',
    unsupported: [
      ...query.unsupported,
      'Modifier catalog is updating; only the item name was sent.',
    ],
    submit: false,
  };
}
