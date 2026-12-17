import { migrate } from '../src/migrate';

export default async function setup() {
  await migrate();
}
