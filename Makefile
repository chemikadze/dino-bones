.PHONY: build deploy

build:
	npm run build

deploy:
	./deploy.sh $(REMOTE)
