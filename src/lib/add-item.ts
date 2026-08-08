export interface AddItemFormInput {
  title: string;
  rawUrl: string;
  howToBuy: string;
  priceInput: string;
  price: number | null;
}

/**
 * Validate add-item form fields before create.
 * With a URL, only the URL is required. Without one, title, price, and how-to-buy are required.
 */
export function validateAddItemForm(
  input: AddItemFormInput,
): string | null {
  if (input.priceInput && input.price == null) {
    return "Price must be a valid number.";
  }

  if (input.rawUrl) {
    return null;
  }

  if (!input.title) {
    return "Title is required without a URL.";
  }

  if (input.price == null) {
    return "Price is required without a URL.";
  }

  if (!input.howToBuy) {
    return "How-to-buy instructions are required without a URL.";
  }

  return null;
}
