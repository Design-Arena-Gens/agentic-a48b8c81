export const metadata = {
  title: "What does this do?",
  description: "A tiny explainer for commands and snippets"
};

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}

