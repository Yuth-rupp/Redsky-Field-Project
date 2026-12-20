PYTHON ?= python3

.PHONY: all train export worldveg clean

all:
	$(PYTHON) ml/run_all.py

worldveg:
	$(PYTHON) ml/worldveg/train_models.py --worldveg-dir data/raw/worldveg

train:
	$(PYTHON) ml/train_models.py

export:
	$(PYTHON) ml/export_forest_json.py

clean:
	rm -rf ml/out
