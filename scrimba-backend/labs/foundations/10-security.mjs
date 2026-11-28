// Local policy and fake-clock rate-limit exercises, not an authentication provider.
export function canEdit(actor,note){
  return !!actor && typeof actor.id==='string' && actor.id.length>0 &&
    actor.id===note.ownerId && actor.tenantId===note.tenantId &&
    typeof actor.tenantId==='string' && actor.tenantId.length>0;
}
export class TokenBucket {
  constructor(capacity,ratePerSecond,now=0){
    if(!Number.isFinite(capacity)||capacity<1||!Number.isFinite(ratePerSecond)||ratePerSecond<=0||!Number.isFinite(now))
      throw Error('Invalid limiter');
    this.capacity=capacity;this.rate=ratePerSecond/1000;this.tokens=capacity;this.last=now;
  }
  take(now,cost=1){
    if(!Number.isFinite(now)||now<this.last||!Number.isFinite(cost)||cost<=0||cost>this.capacity)
      throw Error('Invalid admission');
    this.tokens=Math.min(this.capacity,this.tokens+(now-this.last)*this.rate);
    this.last=now;
    if(this.tokens<cost)return {allowed:false,retryMs:Math.ceil((cost-this.tokens)/this.rate)};
    this.tokens-=cost;
    return {allowed:true,remaining:this.tokens};
  }
}
