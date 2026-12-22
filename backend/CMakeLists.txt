cmake_minimum_required(VERSION 3.16)
project(BalancedTreeEmployeeIndex LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

include_directories(include)

add_executable(server src/main.cpp)
if(WIN32)
  target_link_libraries(server ws2_32)
endif()
find_package(Threads REQUIRED)
target_link_libraries(server Threads::Threads)

add_executable(tests src/tests.cpp)
add_executable(benchmark src/benchmark_cli.cpp)

