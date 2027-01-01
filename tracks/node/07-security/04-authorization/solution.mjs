const deny = (reason) => ({ allowed: false, reason });
const allow = (reason) => ({ allowed: true, reason });

export function authorize(user, action, resource) {
  if (!user || typeof user !== 'object' || !resource) return deny('not authenticated');
  if (user.orgId === undefined || user.orgId !== resource.orgId) return deny('different organization');

  switch (user.role) {
    case 'admin':
      return ['read', 'create', 'update', 'delete', 'publish'].includes(action) ? allow('admin') : deny(`unknown action ${action}`);
    case 'editor':
      if (action === 'read' || action === 'create') return allow('editor may read and create');
      if (action === 'update') {
        if (resource.ownerId !== user.id) return deny('editors may only change their own documents');
        return resource.status === 'published' ? deny('published documents are read-only for editors') : allow('owner edit');
      }
      if (action === 'delete') return resource.ownerId === user.id ? allow('owner delete') : deny('editors may only delete their own documents');
      return deny(`editors may not ${action}`);
    case 'viewer':
      return action === 'read' ? allow('viewer may read') : deny('viewers are read-only');
    default:
      return deny('unknown role');
  }
}

export function getDocumentFor(user, docs, id, action = 'read') {
  const doc = docs.find((d) => d.id === id);
  if (!user || !doc || doc.orgId !== user.orgId) return { status: 404 };
  return authorize(user, action, doc).allowed ? { status: 200, doc } : { status: 403 };
}

export function listDocumentsFor(user, docs) {
  if (!user) return [];
  return docs.filter((d) => authorize(user, 'read', d).allowed);
}
