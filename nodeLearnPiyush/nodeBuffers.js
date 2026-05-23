import { Buffer } from "buffer";

const emptyBuf = Buffer.alloc(4);
console.log(emptyBuf);

const bufFromString = Buffer.from("Chandrakant");
console.log(bufFromString.toString());

const bufFillValue = Buffer.alloc(8).fill("Hello");
console.log(bufFillValue.toLocaleString());
