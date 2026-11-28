export class InputError extends Error {}
export function parsePositiveInt(raw, max=Number.MAX_SAFE_INTEGER) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) throw new InputError('Expected decimal integer');
  const n=Number(raw);
  if (!Number.isSafeInteger(n) || n<1 || n>max) throw new InputError('Integer out of range');
  return n;
}
export function parseFilters(params) {
  for (const key of params.keys()) {
    if (!['q','limit'].includes(key) || params.getAll(key).length!==1)
      throw new InputError('Unknown or repeated filter');
  }
  const q=params.get('q')??'';
  if (q.length>100) throw new InputError('Search too long');
  return {q:q.toLowerCase(),limit:parsePositiveInt(params.get('limit')??'20',100)};
}
export function validateProduct(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw) ||
      Object.keys(raw).some(k=>!['name','priceCents'].includes(k)))
    throw new InputError('Expected product object');
  const {name,priceCents}=raw;
  if(typeof name!=='string'||!name.trim()||Buffer.byteLength(name,'utf8')>200||
     !Number.isSafeInteger(priceCents)||priceCents<0||priceCents>1_000_000)
    throw new InputError('Invalid product');
  return {name:name.trim(),priceCents};
}
export function invoiceTotal(items) {
  let total=0;
  for(const {priceCents,quantity} of items){
    if(!Number.isSafeInteger(priceCents)||priceCents<0||
       !Number.isSafeInteger(quantity)||quantity<1) throw new InputError('Invalid line');
    total+=priceCents*quantity;
    if(!Number.isSafeInteger(total))throw new InputError('Total overflow');
  }
  return total;
}
