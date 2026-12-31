import { createHash } from 'node:crypto';
import { deflateSync, inflateSync } from 'node:zlib';

export function hashObject(type, content) {
  throw new Error('TODO: hashObject');
}

export function initRepo(dir) {
  throw new Error('TODO: initRepo');
}

export function writeObject(repo, type, content) {
  throw new Error('TODO: writeObject');
}

export function readObject(repo, sha) {
  throw new Error('TODO: readObject');
}

export function writeTree(repo, files) {
  throw new Error('TODO: writeTree');
}

export function readTree(repo, sha) {
  throw new Error('TODO: readTree');
}

export function commit(repo, options) {
  throw new Error('TODO: commit');
}

export function readCommit(repo, sha) {
  throw new Error('TODO: readCommit');
}

export function log(repo, branch = 'main') {
  throw new Error('TODO: log');
}

export function readFileAt(repo, commitSha, path) {
  throw new Error('TODO: readFileAt');
}

export function checkout(repo, commitSha, targetDir) {
  throw new Error('TODO: checkout');
}
