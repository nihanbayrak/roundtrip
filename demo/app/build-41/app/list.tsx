// Pantry: a fictional app for the Roundtrip demo. Not a real product.
import { Header, Input, List } from "../ui";
import { useList } from "../list";

export default function ShoppingListScreen() {
  const { items, add } = useList();
  return (
    <>
      <Header title="Shopping list" />
      <Input placeholder="Add an item" onSubmit={add} />
      <List items={items} empty="Nothing to buy yet" />
    </>
  );
}
