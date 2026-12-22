CXX := g++
CXXFLAGS := -std=c++17 -O3 -Wall -Wextra -Wno-unused-parameter -Iinclude
LDFLAGS := -pthread
ifeq ($(OS),Windows_NT)
  LDFLAGS += -lws2_32
  EXT := .exe
else
  EXT :=
endif

all: bin/server$(EXT) bin/tests$(EXT) bin/benchmark$(EXT)

bin:
	mkdir -p bin data

bin/server$(EXT): src/main.cpp include/*.hpp | bin
	$(CXX) $(CXXFLAGS) src/main.cpp -o $@ $(LDFLAGS)

bin/tests$(EXT): src/tests.cpp include/*.hpp | bin
	$(CXX) $(CXXFLAGS) src/tests.cpp -o $@

bin/benchmark$(EXT): src/benchmark_cli.cpp include/*.hpp | bin
	$(CXX) $(CXXFLAGS) src/benchmark_cli.cpp -o $@

test: bin/tests$(EXT)
	./bin/tests$(EXT)

bench: bin/benchmark$(EXT)
	./bin/benchmark$(EXT) 2 random data/latest_benchmark.json

clean:
	rm -rf bin

