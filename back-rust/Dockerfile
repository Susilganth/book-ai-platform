FROM rust:1.82-slim AS builder
WORKDIR /app
COPY Cargo.toml ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/book-ai-backend /usr/local/bin/book-ai-backend
ENV DATABASE_PATH=/data/db.sqlite3
VOLUME ["/data"]
EXPOSE 8000
CMD ["book-ai-backend"]
