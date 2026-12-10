const { sumBy } = require("lodash");
const countBy = require("lodash/countBy");
const groupBy = require("lodash/groupBy");

const dummy = (blogs) => {
  return 1;
};

const totalLikes = (blogs) => {
  const total = (sum, blog) => {
    return sum + blog.likes;
  };

  return blogs.lengh === 0 ? 0 : blogs.reduce(total, 0);
};

const favoriteBlog = (blogs) => {
  if (blogs.length === 0) return null;
  return blogs.reduce((best, blog) => (blog.likes > best.likes ? blog : best));
};

const mostBlogs = (blogs) => {
  if (blogs.length === 0) return null;

  const authors = Object.entries(countBy(blogs, (blog) => blog.author));

  const author = authors.reduce((most, author) =>
    author[1] > most[1] ? author : most,
  );

  return { author: author[0], blogs: author[1] };
};

const mostLikes = (blogs) => {
  if (blogs.length === 0) return null;

  const scores = {};
  for (const blog of blogs) {
    scores[blog.author] = (scores[blog.author] || 0) + blog.likes;
  }

  const scoreArr = Object.entries(scores);

  const [author, likes] = scoreArr.reduce((most, actual) =>
    actual[1] > most[1] ? actual : most,
  );

  return {author: author, likes: likes};
};

module.exports = {
  dummy,
  totalLikes,
  favoriteBlog,
  mostBlogs,
  mostLikes,
};
