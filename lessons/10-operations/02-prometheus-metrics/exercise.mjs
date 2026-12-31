export function createRegistry() {
  return {
    counter(options) { throw new Error('TODO: counter'); },
    gauge(options) { throw new Error('TODO: gauge'); },
    histogram(options) { throw new Error('TODO: histogram'); },
    render() { throw new Error('TODO: render'); },
  };
}
