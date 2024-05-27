import process from 'node:process';

console.log(process.argv);

const mission = 'learn';
if(mission === "learn"){
    console.log("Time to write some Node code!");
}else{
    console.log("Is " + mission + " fun?");
}