# 08 — TypeScript

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

32 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 202

**Intro** · 1:17

**Concept and mental model.** TypeScript adds static analysis to JavaScript and erases types during compilation. It does not validate untrusted data at runtime.

**Practice / active recall.** Compare a compiler error with a runtime JSON validation error.

**My notes:** <!-- Add your own observations here. -->

## TypeScript Fundamentals

### Lesson 203

**Introduction** · 6:09

**Concept and mental model.** TypeScript models allowed program states, catches mismatches and enables tooling. Strict mode reveals nullable and implicit-any assumptions.

**Practice / active recall.** Enable strict in tsconfig and inspect errors in a small existing JS function.

**My notes:** <!-- Add your own observations here. -->

### Lesson 204

**Intro to Pizza app (1)** · 10:08

**Concept and mental model.** Use a pizza ordering domain to model menu items, order lifecycle and IDs.

**Practice / active recall.** Sketch types for Pizza and Order before implementation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 205

**Move code to TS** · 3:06

**Concept and mental model.** Incrementally migrate JS to TS, choose tsconfig module/target settings and fix type errors rather than suppressing them.

**Practice / active recall.** Rename a practice file to .ts and run tsc --noEmit.

**My notes:** <!-- Add your own observations here. -->

### Lesson 206

**Defensive coding** · 4:34

**Concept and mental model.** Defensive coding checks assumptions at trust boundaries. Static types cannot guarantee an API response or user input is valid.

**Practice / active recall.** Accept unknown input, narrow it and reject invalid shape.

**My notes:** <!-- Add your own observations here. -->

### Lesson 207

**Obligatory types basics lesson** · 3:50

**Concept and mental model.** Primitive annotations include string, number, boolean; inference handles simple initializers. Use unknown for untrusted values.

**Practice / active recall.** Compare let quantity=1 with let quantity:number=1 and assign a string to observe the error.

**My notes:** <!-- Add your own observations here. -->

### Lesson 208

**Add type to orderId** · 1:23

**Concept and mental model.** Annotate identifier parameters according to the domain. Distinguish numeric and string IDs; parse external values explicitly.

**Practice / active recall.** function findOrder(orderId:number) { /* lookup */ }.

**My notes:** <!-- Add your own observations here. -->

### Lesson 209

**Defining Custom Types** · 3:46

**Concept and mental model.** Type aliases and interfaces describe structural shapes. They are compile-time contracts, not runtime objects.

**Practice / active recall.** type Pizza={id:number;name:string;price:number}; assign an invalid object.

**My notes:** <!-- Add your own observations here. -->

### Lesson 210

**Adding a Pizza type** · 4:13

**Concept and mental model.** Model pizza properties with required fields and immutable identifiers where useful.

**Practice / active recall.** Create type Pizza and a typed menu; reject a missing price.

**My notes:** <!-- Add your own observations here. -->

### Lesson 211

**Nested object types (5)** · 5:12

**Concept and mental model.** Nested object types compose domain structures rather than duplicating field declarations.

**Practice / active recall.** type Order={id:number;pizza:Pizza;quantity:number}; access order.pizza.name.

**My notes:** <!-- Add your own observations here. -->

### Lesson 212

**Optional properties (6)** · 2:41

**Concept and mental model.** Optional properties use ? and may be undefined; optional differs from nullable. exactOptionalPropertyTypes further distinguishes absence.

**Practice / active recall.** type User={nickname?:string}; handle missing nickname with ??.

**My notes:** <!-- Add your own observations here. -->

### Lesson 213

**Adding an Order type** · 1:19

**Concept and mental model.** Define the order shape around real lifecycle invariants and avoid inconsistent duplicate state.

**Practice / active recall.** type Order={id:number;pizzaId:number;status:'ordered'|'completed'}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 214

**Typing arrays** · 4:37

**Concept and mental model.** Array types use T[] or Array<T>. ReadonlyArray<T> prevents mutation through that reference.

**Practice / active recall.** const menu:Pizza[]=[]; try pushing a non-Pizza value.

**My notes:** <!-- Add your own observations here. -->

### Lesson 215

**Type orderQueue** · 4:10

**Concept and mental model.** A typed queue restricts all stored elements to the order contract. Empty arrays can need an explicit type.

**Practice / active recall.** const orderQueue:Order[]=[]; guard shift() because it can return undefined.

**My notes:** <!-- Add your own observations here. -->

### Lesson 216

**Literal types** · 2:40

**Concept and mental model.** Literal types represent exact values rather than broad strings or numbers.

**Practice / active recall.** type Status='ordered'; compare const status='ordered' with let status='ordered'.

**My notes:** <!-- Add your own observations here. -->

### Lesson 217

**Unions** · 2:58

**Concept and mental model.** Union types permit multiple alternatives; operations must be valid for the narrowed member.

**Practice / active recall.** type Id=string|number; use typeof before calling string methods.

**My notes:** <!-- Add your own observations here. -->

### Lesson 218

**Update order status to use literal type unions** · 2:59

**Concept and mental model.** Represent order status with a literal union to prevent invalid values. For complex state transitions, use a discriminated union.

**Practice / active recall.** type Status='ordered'|'completed'|'cancelled'; reject 'done'.

**My notes:** <!-- Add your own observations here. -->

### Lesson 219

**Add ids to pizzas** · 2:38

**Concept and mental model.** Assign stable IDs independently of display names; uniqueness requires runtime enforcement.

**Practice / active recall.** Add numeric id to Pizza and test that duplicate IDs are rejected by the data store.

**My notes:** <!-- Add your own observations here. -->

### Lesson 220

**Type Narrowing** · 4:56

**Concept and mental model.** Narrow unions with typeof, instanceof, in, equality or custom type predicates. Control flow analysis tracks branches.

**Practice / active recall.** function format(id:string|number){return typeof id==='number'?id.toString():id.trim()}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 221

**Be explicit whenever you can** · 2:11

**Concept and mental model.** Explicit annotations help public boundaries and complex inferred types; avoid noisy redundant local annotations.

**Practice / active recall.** Give an exported function a stable return type and use inference inside it.

**My notes:** <!-- Add your own observations here. -->

### Lesson 222

**Function return types** · 2:57

**Concept and mental model.** Function return annotations document expected outputs and detect accidental omissions.

**Practice / active recall.** function total(p:Pizza,n:number):number{return p.price*n}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 223

**Void return type** · 1:55

**Concept and mental model.** void indicates a caller should not depend on the returned value; it differs from never, which represents no normal return.

**Practice / active recall.** function logOrder(o:Order):void{console.log(o.id)}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 224

**TS-specific types: any** · 2:52

**Concept and mental model.** any disables most type checking and can spread through an application. unknown requires narrowing and is safer for external input.

**Practice / active recall.** Replace any with unknown and handle a string branch.

**My notes:** <!-- Add your own observations here. -->

### Lesson 225

**Add return type to getPizzaDetail** · 3:19

**Concept and mental model.** A lookup can fail; return Pizza | undefined or throw a documented domain error. Avoid claiming every lookup succeeds.

**Practice / active recall.** function getPizzaDetail(id:number):Pizza|undefined{return menu.find(p=>p.id===id)}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 226

**Add automatic ids to menu items** · 4:19

**Concept and mental model.** Generate IDs centrally and account for concurrency/persistence. In-memory counters reset on restart and are unsuitable across replicas.

**Practice / active recall.** Compare a practice counter with database-generated IDs or crypto.randomUUID().

**My notes:** <!-- Add your own observations here. -->

### Lesson 227

**Utility Types & Partial** · 7:04

**Concept and mental model.** Partial<T> makes every top-level property optional; useful for patches but runtime checks still enforce allowed changes.

**Practice / active recall.** type PizzaPatch=Partial<Pick<Pizza,'name'|'price'>>.

**My notes:** <!-- Add your own observations here. -->

### Lesson 228

**Omit Utility Type** · 7:00

**Concept and mental model.** Omit<T,K> constructs a type excluding selected keys; it does not remove those keys from runtime objects.

**Practice / active recall.** type NewPizza=Omit<Pizza,'id'>; compare with destructuring.

**My notes:** <!-- Add your own observations here. -->

### Lesson 229

**Fix TS warnings with Omit** · 4:07

**Concept and mental model.** Use Omit to distinguish create-input from stored entity instead of inventing dummy IDs.

**Practice / active recall.** function createPizza(input:Omit<Pizza,'id'>):Pizza { return {...input,id:1}; }.

**My notes:** <!-- Add your own observations here. -->

### Lesson 230

**Generics** · 7:21

**Concept and mental model.** Generics parameterize types or functions while preserving relationships between input and output. Constraints express required capabilities.

**Practice / active recall.** function first<T>(items:T[]):T|undefined{return items[0]}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 231

**Generic functions in the pizza restaurant** · 3:23

**Concept and mental model.** Reuse generic functions for similar domain operations, such as selecting by id with a constraint.

**Practice / active recall.** function byId<T extends {id:number}>(xs:T[],id:number){return xs.find(x=>x.id===id)}.

**My notes:** <!-- Add your own observations here. -->

### Lesson 232

**Explicitly type generic function calls** · 4:22

**Concept and mental model.** Type arguments can be inferred or explicitly supplied when inference lacks context. Avoid explicit types that mask an incorrect contract.

**Practice / active recall.** first<Pizza>([]) returns Pizza|undefined; compare first(menu).

**My notes:** <!-- Add your own observations here. -->

### Lesson 233

**Conclusion... for now** · 1:52

**Concept and mental model.** Review domain models, unions, narrowing, utility types and generics.

**Practice / active recall.** Build a small typed order service and validate external input separately with runtime schemas.

**My notes:** <!-- Add your own observations here. -->

