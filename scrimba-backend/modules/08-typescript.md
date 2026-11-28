# 08 — TypeScript

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

32 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: typed domain models and runtime boundaries

### 1. Setup and type system

TypeScript checks JavaScript programs statically and erases types during compilation. It does not validate network data by itself. Use strict mode, explicit module semantics and runtime checks at trust boundaries.

```bash
mkdir ts-orders
cd ts-orders
npm init -y
npm install -D typescript @types/node
npm pkg set type=module
```

Create tsconfig.json:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

```ts
// Primitive, object, array and union types
type Id = number | string;
type Pizza = { readonly id: number; name: string; priceCents: number };
type Customer = { id: string; nickname?: string };
const menu: Pizza[] = [{ id: 1, name: 'Margherita', priceCents: 500 }];
function normalizeId(id: Id): string {
  return typeof id === 'number' ? String(id) : id.trim();
}
function first<T>(items: readonly T[]): T | undefined { return items[0]; }
console.log(first(menu)?.name); // Margherita
```

Type aliases and interfaces model structural contracts. Literal types constrain values; unions represent alternatives; narrowing establishes which alternative is present. Optional properties differ from nullable values. With exactOptionalPropertyTypes, omission differs from explicitly assigning undefined unless the type allows it.

### 2. Complete worked project: typed order service

Create src/orders.ts. The order model uses discriminated unions to ensure required fields match lifecycle state. Runtime validation converts unknown data into a typed value. Business rules live in functions instead of being scattered around the UI.

```ts
export type Pizza = {
  readonly id: number;
  readonly name: string;
  readonly priceCents: number;
};
type NewPizza = Omit<Pizza, 'id'>;
type OrderBase = {
  readonly id: number;
  readonly pizzaId: number;
  readonly quantity: number;
  readonly unitPriceCents: number;
};
type Pending = OrderBase & { status: 'pending' };
type Completed = OrderBase & { status: 'completed'; completedAt: Date };
type Cancelled = OrderBase & { status: 'cancelled'; reason: string };
export type Order = Pending | Completed | Cancelled;
type OrderInput = { pizzaId: number; quantity: number };

export function parseOrder(input: unknown): OrderInput {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw Error('Expected order object');
  const candidate = input as Record<string, unknown>;
  const { pizzaId, quantity } = candidate;
  if (typeof pizzaId !== 'number' || !Number.isSafeInteger(pizzaId) || pizzaId < 1 ||
      typeof quantity !== 'number' || !Number.isSafeInteger(quantity) ||
      quantity < 1 || quantity > 20)
    throw Error('Invalid order');
  return { pizzaId, quantity };
}
export function byId<T extends { readonly id: number }>(
  records: readonly T[], id: number
): T | undefined {
  return records.find(record => record.id === id);
}
export class OrderService {
  private pizzas: Pizza[] = [];
  private orders: Order[] = [];
  private nextPizzaId = 1;
  private nextOrderId = 1;

  addPizza(input: NewPizza): Pizza {
    if (!input.name.trim() || !Number.isSafeInteger(input.priceCents) ||
        input.priceCents < 0 || input.priceCents > 1000000)
      throw Error('Invalid pizza');
    const pizza: Pizza = { id: this.nextPizzaId++, name: input.name.trim(),
      priceCents: input.priceCents };
    this.pizzas.push(pizza);
    return { ...pizza };
  }
  getPizzaDetail(id: number): Pizza | undefined {
    const pizza = byId(this.pizzas, id);
    return pizza ? { ...pizza } : undefined;
  }
  updatePizza(id: number, patch: Partial<Pick<Pizza, 'name' | 'priceCents'>>): Pizza {
    const index = this.pizzas.findIndex(p => p.id === id);
    const previous = this.pizzas[index];
    if (!previous) throw Error('Pizza not found');
    const next = { ...previous, ...patch, id };
    if (typeof next.name !== 'string' || !next.name.trim() ||
        !Number.isSafeInteger(next.priceCents) || next.priceCents < 0 ||
        next.priceCents > 1000000) throw Error('Invalid pizza');
    this.pizzas[index] = next;
    return { ...next };
  }
  placeOrder(raw: unknown): Pending {
    const input = parseOrder(raw);
    const pizza = this.getPizzaDetail(input.pizzaId);
    if (!pizza) throw Error('Pizza not found');
    const order: Pending = {
      id: this.nextOrderId++, pizzaId: pizza.id, quantity: input.quantity,
      unitPriceCents: pizza.priceCents, status: 'pending'
    };
    this.orders.push(order);
    return { ...order };
  }
  completeOrder(id: number): Completed {
    const index = this.orders.findIndex(o => o.id === id);
    const order = this.orders[index];
    if (!order || order.status !== 'pending') throw Error('Order cannot be completed');
    const completed: Completed = { ...order, status: 'completed', completedAt: new Date() };
    this.orders[index] = completed;
    return { ...completed, completedAt: new Date(completed.completedAt) };
  }
  cancelOrder(id: number, reason: string): Cancelled {
    const index = this.orders.findIndex(o => o.id === id);
    const order = this.orders[index];
    if (!order || order.status !== 'pending' || !reason.trim())
      throw Error('Order cannot be cancelled');
    const cancelled: Cancelled = { ...order, status: 'cancelled', reason };
    this.orders[index] = cancelled;
    return { ...cancelled };
  }
}
export function orderTotal(order: Order): number {
  return order.quantity * order.unitPriceCents;
}
export function describe(order: Order): string {
  switch (order.status) {
    case 'pending': return 'Waiting';
    case 'completed': return order.completedAt.toISOString();
    case 'cancelled': return order.reason;
    default: {
      const exhaustive: never = order;
      return exhaustive;
    }
  }
}
```

Create src/orders.test.ts:

```ts
import assert from 'node:assert/strict';
import { OrderService, orderTotal } from './orders.js';
const service = new OrderService();
const pizza = service.addPizza({ name: 'Margherita', priceCents: 500 });
const order = service.placeOrder({ pizzaId: pizza.id, quantity: 2 });
assert.equal(orderTotal(order), 1000);
assert.equal(order.status, 'pending');
service.updatePizza(pizza.id, { priceCents: 600 });
assert.equal(orderTotal(order), 1000); // historical unit price
assert.equal(service.completeOrder(order.id).status, 'completed');
assert.throws(() => service.completeOrder(order.id));
assert.throws(() => service.placeOrder({ pizzaId: pizza.id, quantity: -1 }));
assert.throws(() => service.placeOrder({ pizzaId: '1', quantity: 2 }));
assert.equal(service.getPizzaDetail(999), undefined);
console.log('All order tests passed');
```

Run `npx tsc --noEmit`, then `npx tsc && node dist/orders.test.js`. Expected: the compiler accepts valid contracts and runtime assertions pass. The in-memory service is a local model, not distributed storage; a production service uses database IDs and atomic transitions.

### 3. Utility types, generics and API design

| Type | Meaning | Typical use |
| --- | --- | --- |
| Partial<T> | All top-level properties optional | Patch inputs |
| Pick<T,K> | Only selected properties | Public DTO |
| Omit<T,K> | Exclude named properties | Create input |
| Readonly<T> | Readonly top-level properties | Immutable interface |
| Record<K,V> | Mapping of keys to values | Lookup table |
| unknown | Any value, narrowing required | External inputs |
| any | Disables most type checks | Avoid except deliberate integration |
| never | No possible value | Exhaustive branching |

Utility types do not change runtime objects. Omit<User,'passwordHash'> is not a serializer; create a new explicit response object to actually remove sensitive fields. Generics preserve relationships: a generic lookup constrained by {id:number} returns the specific input entity type, not a broad base type. Type assertions do not validate; use guards or schemas.

### 4. Mastery check and answers

- Why use unknown instead of any? Unknown forces narrowing; any bypasses checking.
- Why does lookup return T | undefined? Missing records are a real possibility.
- Why use a discriminated union for status? It ties each state to its required fields and allows exhaustive handling.
- Why preserve historical order price? A later menu edit should not silently change an existing order.
- Why cannot TypeScript secure an HTTP endpoint? Types vanish at runtime; validate, authorize and enforce constraints independently.

References: [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html), [TSConfig reference](https://www.typescriptlang.org/tsconfig/).


## Numbered lesson guide

### Lesson 202

**Intro**

**Explanation.** TypeScript adds static analysis to JavaScript and erases types during compilation. It does not validate untrusted data at runtime.

**Example / practice.** Compare a compiler error with a runtime JSON validation error.

**My notes:**

## TypeScript Fundamentals

### Lesson 203

**Introduction**

**Explanation.** TypeScript models allowed program states, catches mismatches and enables tooling. Strict mode reveals nullable and implicit-any assumptions.

**Example / practice.** Enable strict in tsconfig and inspect errors in a small existing JS function.

**My notes:**

### Lesson 204

**Intro to Pizza app (1)**

**Explanation.** Use a pizza ordering domain to model menu items, order lifecycle and IDs.

**Example / practice.** Sketch types for Pizza and Order before implementation.

**My notes:**

### Lesson 205

**Move code to TS**

**Explanation.** Incrementally migrate JS to TS, choose tsconfig module/target settings and fix type errors rather than suppressing them.

**Example / practice.** Rename a practice file to .ts and run tsc --noEmit.

**My notes:**

### Lesson 206

**Defensive coding**

**Explanation.** Defensive coding checks assumptions at trust boundaries. Static types cannot guarantee an API response or user input is valid.

**Example / practice.** Accept unknown input, narrow it and reject invalid shape.

**My notes:**

### Lesson 207

**Obligatory types basics lesson**

**Explanation.** Primitive annotations include string, number, boolean; inference handles simple initializers. Use unknown for untrusted values.

**Example / practice.** Compare let quantity=1 with let quantity:number=1 and assign a string to observe the error.

**My notes:**

### Lesson 208

**Add type to orderId**

**Explanation.** Annotate identifier parameters according to the domain. Distinguish numeric and string IDs; parse external values explicitly.

**Example / practice.** function findOrder(orderId:number) { /* lookup */ }.

**My notes:**

### Lesson 209

**Defining Custom Types**

**Explanation.** Type aliases and interfaces describe structural shapes. They are compile-time contracts, not runtime objects.

**Example / practice.** type Pizza={id:number;name:string;price:number}; assign an invalid object.

**My notes:**

### Lesson 210

**Adding a Pizza type**

**Explanation.** Model pizza properties with required fields and immutable identifiers where useful.

**Example / practice.** Create type Pizza and a typed menu; reject a missing price.

**My notes:**

### Lesson 211

**Nested object types (5)**

**Explanation.** Nested object types compose domain structures rather than duplicating field declarations.

**Example / practice.** type Order={id:number;pizza:Pizza;quantity:number}; access order.pizza.name.

**My notes:**

### Lesson 212

**Optional properties (6)**

**Explanation.** Optional properties use ? and may be undefined; optional differs from nullable. exactOptionalPropertyTypes further distinguishes absence.

**Example / practice.** type User={nickname?:string}; handle missing nickname with ??.

**My notes:**

### Lesson 213

**Adding an Order type**

**Explanation.** Define the order shape around real lifecycle invariants and avoid inconsistent duplicate state.

**Example / practice.** type Order={id:number;pizzaId:number;status:'ordered'|'completed'}.

**My notes:**

### Lesson 214

**Typing arrays**

**Explanation.** Array types use T[] or Array<T>. ReadonlyArray<T> prevents mutation through that reference.

**Example / practice.** const menu:Pizza[]=[]; try pushing a non-Pizza value.

**My notes:**

### Lesson 215

**Type orderQueue**

**Explanation.** A typed queue restricts all stored elements to the order contract. Empty arrays can need an explicit type.

**Example / practice.** const orderQueue:Order[]=[]; guard shift() because it can return undefined.

**My notes:**

### Lesson 216

**Literal types**

**Explanation.** Literal types represent exact values rather than broad strings or numbers.

**Example / practice.** type Status='ordered'; compare const status='ordered' with let status='ordered'.

**My notes:**

### Lesson 217

**Unions**

**Explanation.** Union types permit multiple alternatives; operations must be valid for the narrowed member.

**Example / practice.** type Id=string|number; use typeof before calling string methods.

**My notes:**

### Lesson 218

**Update order status to use literal type unions**

**Explanation.** Represent order status with a literal union to prevent invalid values. For complex state transitions, use a discriminated union.

**Example / practice.** type Status='ordered'|'completed'|'cancelled'; reject 'done'.

**My notes:**

### Lesson 219

**Add ids to pizzas**

**Explanation.** Assign stable IDs independently of display names; uniqueness requires runtime enforcement.

**Example / practice.** Add numeric id to Pizza and test that duplicate IDs are rejected by the data store.

**My notes:**

### Lesson 220

**Type Narrowing**

**Explanation.** Narrow unions with typeof, instanceof, in, equality or custom type predicates. Control flow analysis tracks branches.

**Example / practice.** function format(id:string|number){return typeof id==='number'?id.toString():id.trim()}.

**My notes:**

### Lesson 221

**Be explicit whenever you can**

**Explanation.** Explicit annotations help public boundaries and complex inferred types; avoid noisy redundant local annotations.

**Example / practice.** Give an exported function a stable return type and use inference inside it.

**My notes:**

### Lesson 222

**Function return types**

**Explanation.** Function return annotations document expected outputs and detect accidental omissions.

**Example / practice.** function total(p:Pizza,n:number):number{return p.price*n}.

**My notes:**

### Lesson 223

**Void return type**

**Explanation.** void indicates a caller should not depend on the returned value; it differs from never, which represents no normal return.

**Example / practice.** function logOrder(o:Order):void{console.log(o.id)}.

**My notes:**

### Lesson 224

**TS-specific types: any**

**Explanation.** any disables most type checking and can spread through an application. unknown requires narrowing and is safer for external input.

**Example / practice.** Replace any with unknown and handle a string branch.

**My notes:**

### Lesson 225

**Add return type to getPizzaDetail**

**Explanation.** A lookup can fail; return Pizza | undefined or throw a documented domain error. Avoid claiming every lookup succeeds.

**Example / practice.** function getPizzaDetail(id:number):Pizza|undefined{return menu.find(p=>p.id===id)}.

**My notes:**

### Lesson 226

**Add automatic ids to menu items**

**Explanation.** Generate IDs centrally and account for concurrency/persistence. In-memory counters reset on restart and are unsuitable across replicas.

**Example / practice.** Compare a practice counter with database-generated IDs or crypto.randomUUID().

**My notes:**

### Lesson 227

**Utility Types & Partial**

**Explanation.** Partial<T> makes every top-level property optional; useful for patches but runtime checks still enforce allowed changes.

**Example / practice.** type PizzaPatch=Partial<Pick<Pizza,'name'|'price'>>.

**My notes:**

### Lesson 228

**Omit Utility Type**

**Explanation.** Omit<T,K> constructs a type excluding selected keys; it does not remove those keys from runtime objects.

**Example / practice.** type NewPizza=Omit<Pizza,'id'>; compare with destructuring.

**My notes:**

### Lesson 229

**Fix TS warnings with Omit**

**Explanation.** Use Omit to distinguish create-input from stored entity instead of inventing dummy IDs.

**Example / practice.** function createPizza(input:Omit<Pizza,'id'>):Pizza { return {...input,id:1}; }.

**My notes:**

### Lesson 230

**Generics**

**Explanation.** Generics parameterize types or functions while preserving relationships between input and output. Constraints express required capabilities.

**Example / practice.** function first<T>(items:T[]):T|undefined{return items[0]}.

**My notes:**

### Lesson 231

**Generic functions in the pizza restaurant**

**Explanation.** Reuse generic functions for similar domain operations, such as selecting by id with a constraint.

**Example / practice.** function byId<T extends {id:number}>(xs:T[],id:number){return xs.find(x=>x.id===id)}.

**My notes:**

### Lesson 232

**Explicitly type generic function calls**

**Explanation.** Type arguments can be inferred or explicitly supplied when inference lacks context. Avoid explicit types that mask an incorrect contract.

**Example / practice.** first<Pizza>([]) returns Pizza|undefined; compare first(menu).

**My notes:**

### Lesson 233

**Conclusion... for now**

**Explanation.** Review domain models, unions, narrowing, utility types and generics.

**Example / practice.** Build a small typed order service and validate external input separately with runtime schemas.

**My notes:**

