export type Product={readonly id:number;readonly priceCents:number;readonly stock:number};
type Base={readonly id:number;readonly amountCents:number};
export type Order=(Base&{status:'pending'})|(Base&{status:'paid';paymentId:string})|(Base&{status:'cancelled';reason:string});
export function parseQuantity(input:unknown):number{
  if(typeof input!=='number'||!Number.isSafeInteger(input)||input<1||input>100)throw Error('Invalid quantity');
  return input;
}
export function createOrder(id:number,product:Product,input:unknown):Order{
  const quantity=parseQuantity(input);
  if(quantity>product.stock)throw Error('Insufficient stock');
  const amountCents=product.priceCents*quantity;
  if(!Number.isSafeInteger(amountCents)||amountCents<0)throw Error('Invalid total');
  return {id,amountCents,status:'pending'};
}
export function pay(order:Order,paymentId:string):Order{
  if(order.status!=='pending'||!paymentId.trim())throw Error('Invalid transition');
  return {id:order.id,amountCents:order.amountCents,status:'paid',paymentId};
}
export function describe(order:Order):string{
  switch(order.status){
    case 'pending':return 'Awaiting payment';
    case 'paid':return 'Paid';
    case 'cancelled':return order.reason;
    default:{const exhaustive:never=order;return exhaustive;}
  }
}
