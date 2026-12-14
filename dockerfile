# Slim Debian-based Ruby image (not Alpine) for better native extension support
FROM ruby:3.3-slim

WORKDIR /app

# build-essential: native gems (eventmachine, google-protobuf, ffi); git: used inside the dev container
RUN apt-get update -qq && \
    apt-get install -y --no-install-recommends build-essential git && \
    rm -rf /var/lib/apt/lists/*

# Cache the installed gems and keep Bundler's files outside the source bind mount.
COPY Gemfile Gemfile.lock ./
RUN bundle install

WORKDIR /app/site
COPY . .

EXPOSE 4000
CMD ["env", "BUNDLE_GEMFILE=/app/Gemfile", "bundle", "exec", "jekyll", "serve", "--host", "0.0.0.0", "--force_polling"]
