# Typed application design — projects

[Project index](README.md) · [Related module](../modules/08-typescript.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Typed inventory service

**Lessons:** 202–233. Model immutable product ID, stock and unit price. Accept unknown reservation input; return a discriminated outcome instead of throwing for expected domain failures.

```ts
type Product={readonly id:number;name:string;stock:number;priceCents:number};
type Outcome={ok:true;remaining:number}|{ok:false;reason:'invalid'|'insufficient'};
export function reserve(product:Product,quantity:unknown):Outcome{
  if(typeof quantity!=='number'||!Number.isSafeInteger(quantity)||quantity<1)
    return {ok:false,reason:'invalid'};
  if(quantity>product.stock)return {ok:false,reason:'insufficient'};
  return {ok:true,remaining:product.stock-quantity};
}
```

Use strict NodeNext config from lesson 205. Implement generic byId, DTO excluding internal fields, service functions and node:assert tests. **Acceptance:** compile with strict/noUncheckedIndexedAccess; 2 units from stock 3 leaves 1; zero/string invalid; 4 insufficient; original product unchanged. This is pure domain calculation, not a concurrent persistence implementation. Stretch: branded product/order IDs and runtime schema.

## Project B — Order state machine

**Lessons:** 212–232. Model pending, paid and cancelled states; define allowed transition pending→paid or pending→cancelled. Store amount in integer cents and reject illegal transitions.

```ts
type Base={id:number;amountCents:number};
type Order=(Base&{status:'pending'})|(Base&{status:'paid';paymentId:string})|
  (Base&{status:'cancelled';reason:string});
export function pay(order:Order,paymentId:string):Order{
  if(order.status!=='pending'||!paymentId.trim())throw Error('Invalid transition');
  return {id:order.id,amountCents:order.amountCents,status:'paid',paymentId};
}
```

Add cancel, exhaustive describe using never, public DTO and input validation. **Acceptance:** pending pays successfully, duplicate pay rejected, paid cannot cancel under contract, every state exhaustively handled; wrong external field types rejected at runtime. Stretch: idempotent payment callback and optimistic persistence version.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
