// "₹50.00" -> "₹50": whole amounts read faster on the Menu screen. Only a
// trailing ".00" or ",00" goes; "₹49.50" stays as it is.
export function wholeAmount(text: string): string {
  return text.replace(/([.,])00(?=\D*$)/, "");
}
