class LocalStorageWrapper {
  localStorage: Storage;

  constructor() {
    this.localStorage = globalThis.localStorage;
  }

  getItem(key: string) {
    const item: string | null = this.localStorage.getItem(key);

    return item ? JSON.parse(item) : null;
  }

  setItem(key: string, item: unknown) {
    this.localStorage.setItem(key, JSON.stringify(item));
  }

  removeItem(key: string) {
    this.localStorage.removeItem(key);
  }
}

export const localStorageWrapper = new LocalStorageWrapper();
