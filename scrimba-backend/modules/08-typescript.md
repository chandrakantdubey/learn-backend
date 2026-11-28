# 08 — TypeScript

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

32 lessons. Each lesson includes its explanation, worked example, result, practice and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 202

**Intro**

**Explanation.** TypeScript adds static analysis to JavaScript and erases types during compilation. It does not validate untrusted data at runtime.

**Practice / apply.** Compare a compiler error with a runtime JSON validation error.

#### Worked example

```ts
const count: number = 3; console.log(count+1);
```

**Expected result / takeaway:** Prints 4. TypeScript catches incompatible assignments before runtime.

**My notes:**

## TypeScript Fundamentals

### Lesson 203

**Introduction**

**Explanation.** TypeScript models allowed program states, catches mismatches and enables tooling. Strict mode reveals nullable and implicit-any assumptions.

**Practice / apply.** Enable strict in tsconfig and inspect errors in a small existing JS function.

#### Worked example

```ts
function double(n:number):number{return n*2;} // double('2') is a type error
```

**Expected result / takeaway:** Types describe allowed operations; compiled JavaScript still needs runtime validation for external data.

**My notes:**

### Lesson 204

**Intro to Pizza app (1)**

**Explanation.** Use a pizza ordering domain to model menu items, order lifecycle and IDs.

**Practice / apply.** Sketch types for Pizza and Order before implementation.

#### Worked example

```ts
type Pizza={id:number;name:string;priceCents:number}; type Order={pizzaId:number;quantity:number};
```

**Expected result / takeaway:** Separate menu identity from order quantity and capture historical price in a stored order.

**My notes:**

### Lesson 205

**Move code to TS**

**Explanation.** Incrementally migrate JS to TS, choose tsconfig module/target settings and fix type errors rather than suppressing them.

**Practice / apply.** Rename a practice file to .ts and run tsc --noEmit.

#### Worked example

```bash
npm install -D typescript @types/node; npx tsc --init; npx tsc --noEmit
```

**Expected result / takeaway:** Compiler diagnostics identify migration issues; use strict settings and explicit module resolution.

#### 1. Setup and type system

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

**My notes:**

### Lesson 206

**Defensive coding**

**Explanation.** Defensive coding checks assumptions at trust boundaries. Static types cannot guarantee an API response or user input is valid.

**Practice / apply.** Accept unknown input, narrow it and reject invalid shape.

#### Worked example

```ts
function parseName(x:unknown):string{if(typeof x!=='string'||!x.trim())throw Error('Invalid name');return x.trim();}
```

**Expected result / takeaway:** ' Pen ' becomes Pen; null and numeric input are rejected at runtime.

**My notes:**

### Lesson 207

**Obligatory types basics lesson**

**Explanation.** Primitive annotations include string, number, boolean; inference handles simple initializers. Use unknown for untrusted values.

**Practice / apply.** Compare let quantity=1 with let quantity:number=1 and assign a string to observe the error.

#### Worked example

```ts
let price=500; const name:string='Pen'; const active:boolean=true; // price='500' is invalid
```

**Expected result / takeaway:** Inference derives number from 500; string and boolean annotations document intent.

**My notes:**

### Lesson 208

**Add type to orderId**

**Explanation.** Annotate identifier parameters according to the domain. Distinguish numeric and string IDs; parse external values explicitly.

**Practice / apply.** function findOrder(orderId:number) { /* lookup */ }.

#### Worked example

```ts
function findOrder(orderId:number){return {id:orderId};} console.log(findOrder(12));
```

**Expected result / takeaway:** {id:12}; a string ID requires explicit parsing rather than unsafe casting.

**My notes:**

### Lesson 209

**Defining Custom Types**

**Explanation.** Type aliases and interfaces describe structural shapes. They are compile-time contracts, not runtime objects.

**Practice / apply.** type Pizza={id:number;name:string;price:number}; assign an invalid object.

#### Worked example

```ts
type Product={id:number;name:string}; const product:Product={id:1,name:'Pen'};
```

**Expected result / takeaway:** Object shape is enforced statically; omitting name fails compilation.

**My notes:**

### Lesson 210

**Adding a Pizza type**

**Explanation.** Model pizza properties with required fields and immutable identifiers where useful.

**Practice / apply.** Create type Pizza and a typed menu; reject a missing price.

#### Worked example

```ts
type Pizza={id:number;name:string;priceCents:number}; const menu:Pizza[]=[{id:1,name:'Margarita',priceCents:500}];
```

**Expected result / takeaway:** Every menu record must include the declared fields.

**My notes:**

### Lesson 211

**Nested object types (5)**

**Explanation.** Nested object types compose domain structures rather than duplicating field declarations.

**Practice / apply.** type Order={id:number;pizza:Pizza;quantity:number}; access order.pizza.name.

#### Worked example

```ts
type Address={city:string;zip:string}; type Customer={id:number;address:Address};
```

**Expected result / takeaway:** Nested object types model composition; customer.address.city is statically known.

**My notes:**

### Lesson 212

**Optional properties (6)**

**Explanation.** Optional properties use ? and may be undefined; optional differs from nullable. exactOptionalPropertyTypes further distinguishes absence.

**Practice / apply.** type User={nickname?:string}; handle missing nickname with ??.

#### Worked example

```ts
type User={nickname?:string}; const u:User={};console.log(u.nickname??'Anonymous');
```

**Expected result / takeaway:** Anonymous; optional properties may be absent and require a fallback.

**My notes:**

### Lesson 213

**Adding an Order type**

**Explanation.** Define the order shape around real lifecycle invariants and avoid inconsistent duplicate state.

**Practice / apply.** type Order={id:number;pizzaId:number;status:'ordered'|'completed'}.

#### Worked example

```ts
type Order={id:number;pizzaId:number;quantity:number;unitPriceCents:number};
```

**Expected result / takeaway:** Historical unit price belongs to the order, not only to the current menu.

**My notes:**

### Lesson 214

**Typing arrays**

**Explanation.** Array types use T[] or Array<T>. ReadonlyArray<T> prevents mutation through that reference.

**Practice / apply.** const menu:Pizza[]=[]; try pushing a non-Pizza value.

#### Worked example

```ts
const values:number[]=[1,2,3];const names:ReadonlyArray<string>=['A','B'];
```

**Expected result / takeaway:** values accepts numbers; names cannot be mutated through its readonly reference.

**My notes:**

### Lesson 215

**Type orderQueue**

**Explanation.** A typed queue restricts all stored elements to the order contract. Empty arrays can need an explicit type.

**Practice / apply.** const orderQueue:Order[]=[]; guard shift() because it can return undefined.

#### Worked example

```ts
type Order={id:number};const queue:Order[]=[];queue.push({id:1});const order=queue.shift();console.log(order?.id);
```

**Expected result / takeaway:** 1; shift can return undefined when the queue is empty.

**My notes:**

### Lesson 216

**Literal types**

**Explanation.** Literal types represent exact values rather than broad strings or numbers.

**Practice / apply.** type Status='ordered'; compare const status='ordered' with let status='ordered'.

#### Worked example

```ts
type Status='pending';const status:Status='pending';
```

**Expected result / takeaway:** Only the literal pending is valid, not an arbitrary string.

**My notes:**

### Lesson 217

**Unions**

**Explanation.** Union types permit multiple alternatives; operations must be valid for the narrowed member.

**Practice / apply.** type Id=string|number; use typeof before calling string methods.

#### Worked example

```ts
type Id=string|number;function render(id:Id){return typeof id==='number'?String(id):id.trim();}
```

**Expected result / takeaway:** Narrowing enables member-specific operations safely.

**My notes:**

### Lesson 218

**Update order status to use literal type unions**

**Explanation.** Represent order status with a literal union to prevent invalid values. For complex state transitions, use a discriminated union.

**Practice / apply.** type Status='ordered'|'completed'|'cancelled'; reject 'done'.

#### Worked example

```ts
type Status='pending'|'completed'|'cancelled';const status:Status='completed';
```

**Expected result / takeaway:** Invalid status 'done' is a compile error. Use discriminated unions for state-specific fields.

**My notes:**

### Lesson 219

**Add ids to pizzas**

**Explanation.** Assign stable IDs independently of display names; uniqueness requires runtime enforcement.

**Practice / apply.** Add numeric id to Pizza and test that duplicate IDs are rejected by the data store.

#### Worked example

```ts
const pizzas=[{id:1,name:'Cheese'},{id:2,name:'Veg'}];console.log(pizzas.find(p=>p.id===2)?.name);
```

**Expected result / takeaway:** Veg; IDs remain stable when names change. Enforce uniqueness at runtime.

**My notes:**

### Lesson 220

**Type Narrowing**

**Explanation.** Narrow unions with typeof, instanceof, in, equality or custom type predicates. Control flow analysis tracks branches.

**Practice / apply.** function format(id:string|number){return typeof id==='number'?id.toString():id.trim()}.

#### Worked example

```ts
function length(x:string|number){if(typeof x==='string')return x.length;return String(x).length;}
```

**Expected result / takeaway:** length('abc')=3 and length(42)=2; the branch narrows x.

**My notes:**

### Lesson 221

**Be explicit whenever you can**

**Explanation.** Explicit annotations help public boundaries and complex inferred types; avoid noisy redundant local annotations.

**Practice / apply.** Give an exported function a stable return type and use inference inside it.

#### Worked example

```ts
export function total(priceCents:number,quantity:number):number{return priceCents*quantity;}
```

**Expected result / takeaway:** Public return types catch unintended return changes; local inference remains useful.

**My notes:**

### Lesson 222

**Function return types**

**Explanation.** Function return annotations document expected outputs and detect accidental omissions.

**Practice / apply.** function total(p:Pizza,n:number):number{return p.price*n}.

#### Worked example

```ts
function find(id:number):{id:number}|undefined{return id===1?{id}:undefined;}
```

**Expected result / takeaway:** A missing lookup is represented explicitly, so callers must handle it.

**My notes:**

### Lesson 223

**Void return type**

**Explanation.** void indicates a caller should not depend on the returned value; it differs from never, which represents no normal return.

**Practice / apply.** function logOrder(o:Order):void{console.log(o.id)}.

#### Worked example

```ts
function audit(message:string):void{console.log(message);}
```

**Expected result / takeaway:** The caller does not rely on a meaningful return value; void differs from never.

**My notes:**

### Lesson 224

**TS-specific types: any**

**Explanation.** any disables most type checking and can spread through an application. unknown requires narrowing and is safer for external input.

**Practice / apply.** Replace any with unknown and handle a string branch.

#### Worked example

```ts
function safe(x:unknown){if(typeof x==='string')return x.toUpperCase();throw Error('Expected string');}
```

**Expected result / takeaway:** unknown requires narrowing; any would allow arbitrary unsafe calls.

**My notes:**

### Lesson 225

**Add return type to getPizzaDetail**

**Explanation.** A lookup can fail; return Pizza | undefined or throw a documented domain error. Avoid claiming every lookup succeeds.

**Practice / apply.** function getPizzaDetail(id:number):Pizza|undefined{return menu.find(p=>p.id===id)}.

#### Worked example

```ts
type Pizza={id:number;name:string};const menu:Pizza[]=[];function getPizzaDetail(id:number):Pizza|undefined{return menu.find(p=>p.id===id);}
```

**Expected result / takeaway:** Missing data produces undefined rather than an invented Pizza.

**My notes:**

### Lesson 226

**Add automatic ids to menu items**

**Explanation.** Generate IDs centrally and account for concurrency/persistence. In-memory counters reset on restart and are unsuitable across replicas.

**Practice / apply.** Compare a practice counter with database-generated IDs or crypto.randomUUID().

#### Worked example

```ts
let nextId=1;function addPizza(name:string){return {id:nextId++,name};}console.log(addPizza('A'),addPizza('B'));
```

**Expected result / takeaway:** IDs 1 and 2 in one process; a database-generated ID is needed across restarts/replicas.

#### 2. Complete worked project: typed order service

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

**My notes:**

### Lesson 227

**Utility Types & Partial**

**Explanation.** Partial<T> makes every top-level property optional; useful for patches but runtime checks still enforce allowed changes.

**Practice / apply.** type PizzaPatch=Partial<Pick<Pizza,'name'|'price'>>.

#### Worked example

```ts
type Pizza={id:number;name:string;priceCents:number};type Patch=Partial<Pick<Pizza,'name'|'priceCents'>>;const patch:Patch={priceCents:600};
```

**Expected result / takeaway:** Partial permits selected fields to be absent while excluding immutable id.

#### 3. Utility types, generics and API design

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

**My notes:**

### Lesson 228

**Omit Utility Type**

**Explanation.** Omit<T,K> constructs a type excluding selected keys; it does not remove those keys from runtime objects.

**Practice / apply.** type NewPizza=Omit<Pizza,'id'>; compare with destructuring.

#### Worked example

```ts
type StoredUser={id:number;email:string;passwordHash:string};type PublicUser=Omit<StoredUser,'passwordHash'>;
```

**Expected result / takeaway:** The type excludes passwordHash but does not strip runtime properties; build a safe DTO explicitly.

**My notes:**

### Lesson 229

**Fix TS warnings with Omit**

**Explanation.** Use Omit to distinguish create-input from stored entity instead of inventing dummy IDs.

**Practice / apply.** function createPizza(input:Omit<Pizza,'id'>):Pizza { return {...input,id:1}; }.

#### Worked example

```ts
type Pizza={id:number;name:string};function create(input:Omit<Pizza,'id'>):Pizza{return {id:1,...input};}
```

**Expected result / takeaway:** Call create({name:'Pen'}); the service assigns the ID, not the client.

**My notes:**

### Lesson 230

**Generics**

**Explanation.** Generics parameterize types or functions while preserving relationships between input and output. Constraints express required capabilities.

**Practice / apply.** function first<T>(items:T[]):T|undefined{return items[0]}.

#### Worked example

```ts
function first<T>(items:readonly T[]):T|undefined{return items[0];}console.log(first([10,20]));
```

**Expected result / takeaway:** 10; T is inferred as number and output can be undefined.

**My notes:**

### Lesson 231

**Generic functions in the pizza restaurant**

**Explanation.** Reuse generic functions for similar domain operations, such as selecting by id with a constraint.

**Practice / apply.** function byId<T extends {id:number}>(xs:T[],id:number){return xs.find(x=>x.id===id)}.

#### Worked example

```ts
function byId<T extends {id:number}>(xs:T[],id:number):T|undefined{return xs.find(x=>x.id===id);}
```

**Expected result / takeaway:** Works with pizzas and orders while preserving the specific entity type.

**My notes:**

### Lesson 232

**Explicitly type generic function calls**

**Explanation.** Type arguments can be inferred or explicitly supplied when inference lacks context. Avoid explicit types that mask an incorrect contract.

**Practice / apply.** first<Pizza>([]) returns Pizza|undefined; compare first(menu).

#### Worked example

```ts
function first<T>(xs:T[]):T|undefined{return xs[0];}const x=first<string>([]);
```

**Expected result / takeaway:** x is string or undefined; explicit generic arguments help where inference lacks data.

**My notes:**

### Lesson 233

**Conclusion... for now**

**Explanation.** Review domain models, unions, narrowing, utility types and generics.

**Practice / apply.** Build a small typed order service and validate external input separately with runtime schemas.

#### Worked example

```text
Review: strict compiler → domain types → runtime parser → service invariants → tests.
```

**Expected result / takeaway:** Static types reduce mistakes but do not replace authorization, persistence constraints or validation.

#### 4. Mastery check and answers

- Why use unknown instead of any? Unknown forces narrowing; any bypasses checking.
- Why does lookup return T | undefined? Missing records are a real possibility.
- Why use a discriminated union for status? It ties each state to its required fields and allows exhaustive handling.
- Why preserve historical order price? A later menu edit should not silently change an existing order.
- Why cannot TypeScript secure an HTTP endpoint? Types vanish at runtime; validate, authorize and enforce constraints independently.

References: [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html), [TSConfig reference](https://www.typescriptlang.org/tsconfig/).

**My notes:**

