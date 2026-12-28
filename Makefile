.PHONY: migrate seed-demo reset-demo

migrate:
	./tools/manage-api.sh migrate

seed-demo:
	./tools/manage-api.sh seed_demo

# Erases the local database, then seeds it again. Asks first.
reset-demo:
	./tools/manage-api.sh seed_demo --reset
