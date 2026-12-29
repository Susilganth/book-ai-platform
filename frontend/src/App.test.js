import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders BookAI navigation links", () => {
  render(<App />);
  expect(screen.getByText(/Library & Search/i)).toBeInTheDocument();
  expect(screen.getByText(/Free Online Books/i)).toBeInTheDocument();
  expect(screen.getByText(/Ask AI Assistant/i)).toBeInTheDocument();
});
