const assert = require('node:assert')
const { test, after, beforeEach, describe } = require('node:test')
const mongoose = require('mongoose')
const supertest = require('supertest')
const app = require('../app')
const helper = require('./test_helper')
const Blog = require('../models/blog')

const api = supertest(app)

describe('when there is initially some blogs saved', () => {
  beforeEach(async () => {
    await Blog.deleteMany({})

    await Blog.insertMany(helper.initialBlogs)
  })

  test('blogs are returned as json', async () => {
    await api
      .get('/api/blogs')
      .expect(200)
      .expect('Content-Type', /application\/json/)
  })

  test('all blogs are returned', async () => {
    const response = await api.get('/api/blogs')

    assert.strictEqual(response.body.length, helper.initialBlogs.length)
  })

  test('a specific blog is within the returned blogs', async () => {
    const response = await api.get('/api/blogs')

    const titles = response.body.map((e) => e.title)
    const authors = response.body.map((e) => e.author)
    const links = response.body.map((e) => e.url)
    const likes = response.body.map((e) => e.likes)

    assert(titles.includes('First class tests'))
    assert(authors.includes('Robert C. Martin'))
    assert(
      links.includes(
        'http://blog.cleancoder.com/uncle-bob/2017/05/05/TestDefinitions.html',
      ),
    )
    assert(likes.includes(10))
  })

  test('the unique identifier of the blogs is named id', async () => {
    const response = await api.get('/api/blogs')

    response.body.forEach((blog) => {
      assert(blog.id, 'chaque blog doit exposer un id')
      assert.strictEqual(blog._id, undefined, 'pas de _id dans la réponse')
    })
  })

  describe('viewing a specific blog', () => {
    test('succeeds with a valid id', async () => {
      const blogsAtStart = await helper.blogsInDb()
      const blogToView = blogsAtStart[3]

      const resultBlog = await api
        .get(`/api/blogs/${blogToView.id}`)
        .expect(200)
        .expect('Content-Type', /application\/json/)

      assert.deepStrictEqual(resultBlog.body, blogToView)
    })
  })

  describe('addition of a new blog', () => {
    test('succeeds with valid data', async () => {
      const newBlog = {
        title: 'The Joel Test',
        author: 'Joel Spolsky',
        url: 'https://www.joelonsoftware.com/2000/08/09/the-joel-test/',
        likes: 5,
      }

      await api
        .post('/api/blogs')
        .send(newBlog)
        .expect(201)
        .expect('Content-Type', /application\/json/)

      const blogsAtEnd = await helper.blogsInDb()
      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length + 1)

      const titles = blogsAtEnd.map((b) => b.title)
      const authors = blogsAtEnd.map((b) => b.author)
      const likes = blogsAtEnd.map((b) => b.likes)

      assert(titles.includes('The Joel Test'))
      assert(authors.includes('Joel Spolsky'))
      assert(likes.includes(5))
    })

    test('succeeds with 0 likes if likes is missing', async () => {
      const newBlog = {
        title: 'No likes',
        author: 'Anonymous',
        url: 'https://example.com/no-likes',
      }

      await api
        .post('/api/blogs')
        .send(newBlog)
        .expect(201)
        .expect('Content-Type', /application\/json/)

      const blogsAtEnd = await helper.blogsInDb()
      const added = blogsAtEnd.find((b) => b.title === 'No likes')

      assert.strictEqual(added.likes, 0)
    })

    test('fails with status code 400 if title is missing', async () => {
      const newBlog = {
        author: 'Joel Spolsky',
        url: 'https://www.joelonsoftware.com/2000/08/09/the-joel-test/',
        likes: 5,
      }

      await api.post('/api/blogs').send(newBlog).expect(400)

      const blogsAtEnd = await helper.blogsInDb()

      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length)
    })

    test('fails with status code 400 if url is missing', async () => {
      const newBlog = {
        title: 'The Joel Test',
        author: 'Joel Spolsky',
        likes: 5,
      }

      await api.post('/api/blogs').send(newBlog).expect(400)

      const blogsAtEnd = await helper.blogsInDb()

      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length)
    })
  })

  describe('updating a blog', () => {
    test('succeeds with a valid id and updates the likes', async () => {
      const blogsAtStart = await helper.blogsInDb()
      const blogToUpdate = blogsAtStart[0]
      const newLikes = { likes: blogToUpdate.likes + 1 }

      const updatedBlog = await api
        .put(`/api/blogs/${blogToUpdate.id}`)
        .send(newLikes)
        .expect(200)
        .expect('Content-Type', /application\/json/)

      assert.strictEqual(updatedBlog.body.likes, newLikes.likes)

      const blogsAtEnd = await helper.blogsInDb()
      const blogInDb = blogsAtEnd.find((b) => b.id === blogToUpdate.id)

      assert.strictEqual(blogInDb.likes, newLikes.likes)
      assert.strictEqual(blogInDb.title, blogToUpdate.title)
      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length)
    })
  })

  describe('deletion of a blog', () => {
    test('succeeds with status code 204 if id is valid', async () => {
      const blogsAtStart = await helper.blogsInDb()
      const blogToDelete = blogsAtStart[0]

      await api.delete(`/api/blogs/${blogToDelete.id}`).expect(204)

      const blogsAtEnd = await helper.blogsInDb()

      const ids = blogsAtEnd.map((n) => n.id)
      assert(!ids.includes(blogToDelete.id))

      assert.strictEqual(blogsAtEnd.length, helper.initialBlogs.length - 1)
    })
  })
})

after(async () => {
  await mongoose.connection.close()
})
