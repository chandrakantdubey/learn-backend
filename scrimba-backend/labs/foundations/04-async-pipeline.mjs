// Importing the library has no side effects.
export async function aggregate(loadProduct,loadRecommendations){
  const [product,recommendations]=await Promise.allSettled([
    Promise.resolve().then(loadProduct),Promise.resolve().then(loadRecommendations)
  ]);
  if(product.status==='rejected')throw product.reason;
  return {product:product.value,
    recommendations:recommendations.status==='fulfilled'?recommendations.value:[],
    warning:recommendations.status==='rejected'?'Recommendations unavailable':null};
}
export async function fetchJson(url,{fetchImpl=fetch,signal=AbortSignal.timeout(2000)}={}){
  // Trusted, small local fixture endpoints only; use streaming limits for arbitrary large responses.
  const response=await fetchImpl(url,{signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  const type=response.headers.get('content-type')??'';
  if(!type.toLowerCase().startsWith('application/json'))throw Error('Unexpected content type');
  return response.json();
}
